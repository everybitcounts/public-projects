"""
AWS Instance Scheduler Lambda Function
Handles start/stop operations for EC2 instances based on schedule configurations.
"""

import os
import json
import logging
import boto3
from datetime import datetime
from typing import Dict, List, Any

# Configure logging
log_level = os.environ.get('LOG_LEVEL', 'INFO')
logging.basicConfig(level=log_level)
logger = logging.getLogger(__name__)

# AWS clients
ec2 = boto3.client('ec2')
dynamodb = boto3.resource('dynamodb')
sns = boto3.client('sns')

# Environment variables
DYNAMODB_TABLE = os.environ.get('DYNAMODB_TABLE', 'instance-scheduler-schedules')
SNS_TOPIC_ARN = os.environ.get('SNS_TOPIC_ARN', '')
ENVIRONMENT = os.environ.get('ENVIRONMENT', 'dev')


def handler(event: Dict[str, Any], context: Any) -> Dict[str, Any]:
    """
    Lambda handler for instance scheduling.
    
    Event structure:
    {
        "schedule_name": "dev-offhours",
        "action": "start" | "stop",
        "timezone": "America/New_York"
    }
    """
    logger.info(f"Received event: {json.dumps(event)}")
    
    schedule_name = event.get('schedule_name')
    action = event.get('action')
    timezone = event.get('timezone', 'UTC')
    
    if not schedule_name or not action:
        return {
            'statusCode': 400,
            'body': json.dumps({'error': 'Missing schedule_name or action'})
        }
    
    if action not in ['start', 'stop']:
        return {
            'statusCode': 400,
            'body': json.dumps({'error': 'Invalid action. Must be "start" or "stop"'})
        }
    
    try:
        # Get instances for this schedule
        instances = get_scheduled_instances(schedule_name)
        logger.info(f"Found {len(instances)} instances for schedule {schedule_name}")
        
        if not instances:
            return {
                'statusCode': 200,
                'body': json.dumps({
                    'message': 'No instances found for schedule',
                    'schedule': schedule_name
                })
            }
        
        # Perform action
        if action == 'start':
            result = start_instances(instances)
        else:
            result = stop_instances(instances)
        
        # Log to DynamoDB
        log_action(schedule_name, action, instances, result)
        
        # Send notification
        if SNS_TOPIC_ARN:
            send_notification(schedule_name, action, instances, result)
        
        return {
            'statusCode': 200,
            'body': json.dumps({
                'message': f'Successfully processed {action} for {len(instances)} instances',
                'schedule': schedule_name,
                'action': action,
                'instances': result
            })
        }
        
    except Exception as e:
        logger.error(f"Error processing schedule: {e}")
        return {
            'statusCode': 500,
            'body': json.dumps({'error': str(e)})
        }


def get_scheduled_instances(schedule_name: str) -> List[str]:
    """
    Get instance IDs that should be affected by this schedule.
    Queries instances by Schedule tag.
    """
    instances = []
    
    try:
        # Query EC2 instances with matching Schedule tag
        response = ec2.describe_instances(
            Filters=[
                {
                    'Name': 'tag:Schedule',
                    'Values': [schedule_name]
                },
                {
                    'Name': 'tag:Schedulable',
                    'Values': ['true', 'True', 'TRUE']
                }
            ]
        )
        
        for reservation in response.get('Reservations', []):
            for instance in reservation.get('Instances', []):
                instance_id = instance.get('InstanceId')
                state = instance.get('State', {}).get('Name')
                
                # Only include instances in appropriate state
                if instance_id:
                    instances.append({
                        'id': instance_id,
                        'state': state,
                        'name': get_instance_name(instance)
                    })
        
    except Exception as e:
        logger.error(f"Error querying instances: {e}")
        raise
    
    return instances


def get_instance_name(instance: Dict) -> str:
    """Extract instance name from tags."""
    for tag in instance.get('Tags', []):
        if tag.get('Key') == 'Name':
            return tag.get('Value', 'Unnamed')
    return 'Unnamed'


def start_instances(instances: List[Dict]) -> Dict:
    """Start the specified instances."""
    result = {
        'started': [],
        'already_running': [],
        'failed': []
    }
    
    for instance in instances:
        instance_id = instance['id']
        current_state = instance['state']
        
        if current_state == 'running':
            result['already_running'].append(instance_id)
            continue
        
        if current_state not in ['stopped', 'stopping']:
            logger.warning(f"Instance {instance_id} in unexpected state: {current_state}")
            result['failed'].append({'id': instance_id, 'reason': f'Invalid state: {current_state}'})
            continue
        
        try:
            ec2.start_instances(InstanceIds=[instance_id])
            result['started'].append(instance_id)
            logger.info(f"Started instance {instance_id}")
        except Exception as e:
            logger.error(f"Failed to start {instance_id}: {e}")
            result['failed'].append({'id': instance_id, 'reason': str(e)})
    
    return result


def stop_instances(instances: List[Dict]) -> Dict:
    """Stop the specified instances."""
    result = {
        'stopped': [],
        'already_stopped': [],
        'failed': []
    }
    
    for instance in instances:
        instance_id = instance['id']
        current_state = instance['state']
        
        if current_state == 'stopped':
            result['already_stopped'].append(instance_id)
            continue
        
        if current_state != 'running':
            logger.warning(f"Instance {instance_id} in unexpected state: {current_state}")
            result['failed'].append({'id': instance_id, 'reason': f'Invalid state: {current_state}'})
            continue
        
        try:
            ec2.stop_instances(InstanceIds=[instance_id])
            result['stopped'].append(instance_id)
            logger.info(f"Stopped instance {instance_id}")
        except Exception as e:
            logger.error(f"Failed to stop {instance_id}: {e}")
            result['failed'].append({'id': instance_id, 'reason': str(e)})
    
    return result


def log_action(schedule_name: str, action: str, instances: List[Dict], result: Dict) -> None:
    """Log the scheduling action to DynamoDB."""
    table = dynamodb.Table(DYNAMODB_TABLE)
    
    timestamp = datetime.utcnow().isoformat()
    
    try:
        for instance in instances:
            table.put_item(
                Item={
                    'schedule_name': schedule_name,
                    'instance_id': instance['id'],
                    'last_action': action,
                    'last_action_time': timestamp,
                    'instance_name': instance.get('name', 'Unknown'),
                    'environment': ENVIRONMENT
                }
            )
    except Exception as e:
        logger.error(f"Failed to log action to DynamoDB: {e}")


def send_notification(schedule_name: str, action: str, instances: List[Dict], result: Dict) -> None:
    """Send SNS notification about the scheduling action."""
    action_key = 'started' if action == 'start' else 'stopped'
    affected_count = len(result.get(action_key, []))
    failed_count = len(result.get('failed', []))
    
    subject = f"[{ENVIRONMENT.upper()}] Instance Scheduler: {action.title()} - {schedule_name}"
    
    message = f"""
Instance Scheduler Execution Report
====================================
Schedule: {schedule_name}
Action: {action}
Environment: {ENVIRONMENT}
Time: {datetime.utcnow().isoformat()} UTC

Results:
- Successfully {action_key}: {affected_count}
- Already in target state: {len(result.get(f'already_{action_key.rstrip("ed")}ing' if action == 'stop' else 'already_running', result.get('already_stopped', [])))}
- Failed: {failed_count}

Instances Affected:
{chr(10).join([f"  - {inst['id']} ({inst.get('name', 'Unknown')})" for inst in instances])}

{f"Failures:{chr(10)}" + chr(10).join([f"  - {f['id']}: {f['reason']}" for f in result.get('failed', [])]) if failed_count > 0 else ""}
"""
    
    try:
        sns.publish(
            TopicArn=SNS_TOPIC_ARN,
            Subject=subject,
            Message=message
        )
        logger.info("Sent SNS notification")
    except Exception as e:
        logger.error(f"Failed to send SNS notification: {e}")


# For local testing
if __name__ == '__main__':
    # Test event
    test_event = {
        'schedule_name': 'dev-offhours',
        'action': 'stop',
        'timezone': 'America/New_York'
    }
    
    result = handler(test_event, None)
    print(json.dumps(result, indent=2))
