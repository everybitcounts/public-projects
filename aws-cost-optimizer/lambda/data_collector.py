"""
AWS Cost Optimization Dashboard - Data Collector

Collects data from AWS services across multiple accounts and stores in DynamoDB.
Scheduled to run every 15 minutes via EventBridge.
"""

import json
import os
import logging
from datetime import datetime, timedelta
from decimal import Decimal
from typing import List, Dict, Any, Optional
import boto3
from botocore.exceptions import ClientError

# Configure logging
logger = logging.getLogger()
logger.setLevel(logging.INFO)

# Initialize AWS clients
dynamodb = boto3.resource('dynamodb')
sts_client = boto3.client('sts')

# Configuration
TABLE_NAME = os.environ.get('DYNAMODB_TABLE', 'cost-optimization-metrics')
CROSS_ACCOUNT_ROLE_ARNS = json.loads(os.environ.get('CROSS_ACCOUNT_ROLE_ARNS', '[]'))
CACHE_TTL_SECONDS = 900  # 15 minutes


def handler(event, context):
    """Main Lambda handler for data collection."""
    logger.info(f"Starting data collection. Event: {json.dumps(event)}")
    
    try:
        table = dynamodb.Table(TABLE_NAME)
        
        # Collect from primary account
        primary_account_id = boto3.client('sts').get_caller_identity()['Account']
        accounts = [{'account_id': primary_account_id, 'session': boto3.Session()}]
        
        # Collect from cross-account roles
        for role_arn in CROSS_ACCOUNT_ROLE_ARNS:
            try:
                session = assume_role(role_arn)
                account_id = role_arn.split(':')[4]
                accounts.append({'account_id': account_id, 'session': session})
                logger.info(f"Successfully assumed role for account: {account_id}")
            except Exception as e:
                logger.warning(f"Failed to assume role {role_arn}: {str(e)}")
        
        # Initialize aggregated data
        all_rightsizing = []
        all_snapshots = []
        all_instances = []
        all_costs = []
        total_savings = Decimal('0')
        
        # Collect data from each account
        for account in accounts:
            account_id = account['account_id']
            session = account['session']
            
            # Collect Compute Optimizer recommendations
            rightsizing = collect_compute_optimizer(session, account_id)
            all_rightsizing.extend(rightsizing)
            
            # Collect EBS snapshots
            snapshots = collect_snapshots(session, account_id)
            all_snapshots.extend(snapshots)
            
            # Collect EC2 instances for scheduling analysis
            instances = collect_instances(session, account_id)
            all_instances.extend(instances)
            
            # Collect cost data
            costs = collect_costs(session, account_id)
            all_costs.extend(costs)
        
        # Calculate overview metrics
        total_savings = sum(r.get('monthly_savings', 0) for r in all_rightsizing)
        total_monthly_cost = sum(c.get('cost', 0) for c in all_costs)
        
        # Store data in DynamoDB
        ttl = int((datetime.utcnow() + timedelta(seconds=CACHE_TTL_SECONDS)).timestamp())
        
        # Store overview
        table.put_item(Item={
            'pk': 'OVERVIEW',
            'sk': 'METRICS',
            'data': {
                'total_monthly_cost': Decimal(str(total_monthly_cost)),
                'rightsizing_count': len(all_rightsizing),
                'potential_savings': Decimal(str(total_savings)),
                'snapshots_to_review': len([s for s in all_snapshots if s.get('age_days', 0) > 90]),
                'accounts_monitored': len(accounts),
                'last_updated': datetime.utcnow().isoformat()
            },
            'ttl': ttl
        })
        
        # Store rightsizing recommendations
        for rec in all_rightsizing:
            table.put_item(Item={
                'pk': 'RIGHTSIZING',
                'sk': rec['instance_id'],
                'current_type': rec.get('current_type'),
                'recommended_type': rec.get('recommended_type'),
                'monthly_savings': Decimal(str(rec.get('monthly_savings', 0))),
                'account_id': rec.get('account_id'),
                'region': rec.get('region'),
                'finding': rec.get('finding'),
                'ttl': ttl
            })
        
        # Store snapshots
        for snap in all_snapshots:
            table.put_item(Item={
                'pk': 'SNAPSHOTS',
                'sk': snap['snapshot_id'],
                'volume_id': snap.get('volume_id'),
                'size_gb': snap.get('size_gb', 0),
                'age_days': snap.get('age_days', 0),
                'monthly_cost': Decimal(str(snap.get('monthly_cost', 0))),
                'account_id': snap.get('account_id'),
                'region': snap.get('region'),
                'status': snap.get('status'),
                'ttl': ttl
            })
        
        # Store instances
        for instance in all_instances:
            table.put_item(Item={
                'pk': 'SCHEDULING',
                'sk': instance['instance_id'],
                'instance_type': instance.get('instance_type'),
                'state': instance.get('state'),
                'schedule': instance.get('schedule'),
                'potential_savings': Decimal(str(instance.get('potential_savings', 0))),
                'account_id': instance.get('account_id'),
                'region': instance.get('region'),
                'tags': instance.get('tags', {}),
                'ttl': ttl
            })
        
        # Store cost breakdown
        for cost in all_costs:
            table.put_item(Item={
                'pk': 'COSTS',
                'sk': f"{cost['account_id']}#{cost['service']}",
                'service': cost.get('service'),
                'cost': Decimal(str(cost.get('cost', 0))),
                'percentage': Decimal(str(cost.get('percentage', 0))),
                'trend': cost.get('trend', 'stable'),
                'account_id': cost.get('account_id'),
                'ttl': ttl
            })
        
        logger.info(f"Data collection complete. Processed {len(accounts)} accounts.")
        
        return {
            'statusCode': 200,
            'body': json.dumps({
                'message': 'Data collection complete',
                'accounts_processed': len(accounts),
                'rightsizing_recommendations': len(all_rightsizing),
                'snapshots_analyzed': len(all_snapshots),
                'instances_analyzed': len(all_instances)
            })
        }
        
    except Exception as e:
        logger.error(f"Data collection error: {str(e)}")
        raise


def assume_role(role_arn: str) -> boto3.Session:
    """Assume a cross-account IAM role and return a session."""
    assumed_role = sts_client.assume_role(
        RoleArn=role_arn,
        RoleSessionName='CostOptimizationDashboard',
        DurationSeconds=900
    )
    
    credentials = assumed_role['Credentials']
    
    return boto3.Session(
        aws_access_key_id=credentials['AccessKeyId'],
        aws_secret_access_key=credentials['SecretAccessKey'],
        aws_session_token=credentials['SessionToken']
    )


def collect_compute_optimizer(session: boto3.Session, account_id: str) -> List[Dict]:
    """Collect Compute Optimizer EC2 recommendations."""
    recommendations = []
    
    try:
        client = session.client('compute-optimizer', region_name='us-east-1')
        
        # Check if enrolled
        status = client.get_enrollment_status()
        if status.get('status') != 'Active':
            logger.info(f"Compute Optimizer not active for account {account_id}")
            return recommendations
        
        # Get recommendations
        paginator = client.get_paginator('get_ec2_instance_recommendations')
        
        for page in paginator.paginate():
            for rec in page.get('instanceRecommendations', []):
                finding = rec.get('finding', 'UNKNOWN')
                
                if finding in ['OVER_PROVISIONED', 'UNDER_PROVISIONED']:
                    # Get recommended option
                    options = rec.get('recommendationOptions', [])
                    if options:
                        best_option = options[0]
                        
                        recommendations.append({
                            'instance_id': rec.get('instanceArn', '').split('/')[-1],
                            'current_type': rec.get('currentInstanceType'),
                            'recommended_type': best_option.get('instanceType'),
                            'monthly_savings': best_option.get('estimatedMonthlySavings', {}).get('value', 0),
                            'account_id': account_id,
                            'region': rec.get('instanceArn', '').split(':')[3],
                            'finding': finding
                        })
                        
    except ClientError as e:
        logger.warning(f"Compute Optimizer error for {account_id}: {str(e)}")
        
    return recommendations


def collect_snapshots(session: boto3.Session, account_id: str) -> List[Dict]:
    """Collect EBS snapshot information."""
    snapshots = []
    
    for region in ['us-east-1', 'us-west-2', 'eu-west-1']:  # Add more regions as needed
        try:
            ec2 = session.client('ec2', region_name=region)
            
            response = ec2.describe_snapshots(OwnerIds=['self'])
            
            for snap in response.get('Snapshots', []):
                start_time = snap.get('StartTime')
                age_days = (datetime.utcnow() - start_time.replace(tzinfo=None)).days if start_time else 0
                
                # Estimate monthly cost ($0.05/GB-month for standard snapshots)
                size_gb = snap.get('VolumeSize', 0)
                monthly_cost = size_gb * 0.05
                
                snapshots.append({
                    'snapshot_id': snap.get('SnapshotId'),
                    'volume_id': snap.get('VolumeId'),
                    'size_gb': size_gb,
                    'age_days': age_days,
                    'monthly_cost': monthly_cost,
                    'account_id': account_id,
                    'region': region,
                    'status': snap.get('State')
                })
                
        except ClientError as e:
            logger.warning(f"Snapshot error for {account_id}/{region}: {str(e)}")
            
    return snapshots


def collect_instances(session: boto3.Session, account_id: str) -> List[Dict]:
    """Collect EC2 instance information for scheduling analysis."""
    instances = []
    
    for region in ['us-east-1', 'us-west-2', 'eu-west-1']:
        try:
            ec2 = session.client('ec2', region_name=region)
            
            paginator = ec2.get_paginator('describe_instances')
            
            for page in paginator.paginate():
                for reservation in page.get('Reservations', []):
                    for instance in reservation.get('Instances', []):
                        tags = {t['Key']: t['Value'] for t in instance.get('Tags', [])}
                        
                        # Check for scheduling tags
                        schedule = tags.get('Schedule') or tags.get('AutoStop') or None
                        
                        instances.append({
                            'instance_id': instance.get('InstanceId'),
                            'instance_type': instance.get('InstanceType'),
                            'state': instance.get('State', {}).get('Name'),
                            'schedule': schedule,
                            'potential_savings': 0,  # Calculate based on instance type
                            'account_id': account_id,
                            'region': region,
                            'tags': tags
                        })
                        
        except ClientError as e:
            logger.warning(f"Instance error for {account_id}/{region}: {str(e)}")
            
    return instances


def collect_costs(session: boto3.Session, account_id: str) -> List[Dict]:
    """Collect cost breakdown from Cost Explorer."""
    costs = []
    
    try:
        ce = session.client('ce', region_name='us-east-1')
        
        # Get last 30 days of costs
        end_date = datetime.utcnow().strftime('%Y-%m-%d')
        start_date = (datetime.utcnow() - timedelta(days=30)).strftime('%Y-%m-%d')
        
        response = ce.get_cost_and_usage(
            TimePeriod={
                'Start': start_date,
                'End': end_date
            },
            Granularity='MONTHLY',
            Metrics=['UnblendedCost'],
            GroupBy=[
                {'Type': 'DIMENSION', 'Key': 'SERVICE'}
            ]
        )
        
        total_cost = 0
        service_costs = []
        
        for result in response.get('ResultsByTime', []):
            for group in result.get('Groups', []):
                service = group.get('Keys', ['Unknown'])[0]
                cost = float(group.get('Metrics', {}).get('UnblendedCost', {}).get('Amount', 0))
                total_cost += cost
                service_costs.append({
                    'service': service,
                    'cost': cost,
                    'account_id': account_id
                })
        
        # Calculate percentages
        for sc in service_costs:
            sc['percentage'] = (sc['cost'] / total_cost * 100) if total_cost > 0 else 0
            costs.append(sc)
            
    except ClientError as e:
        logger.warning(f"Cost Explorer error for {account_id}: {str(e)}")
        
    return costs
