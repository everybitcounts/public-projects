"""
AWS Cost Optimization Dashboard - API Handler

Handles API Gateway requests and returns cached data from DynamoDB.
"""

import json
import os
import logging
from datetime import datetime, timedelta
from decimal import Decimal
import boto3
from boto3.dynamodb.conditions import Key

# Configure logging
logger = logging.getLogger()
logger.setLevel(logging.INFO)

# Initialize AWS clients
dynamodb = boto3.resource('dynamodb')
table = dynamodb.Table(os.environ.get('DYNAMODB_TABLE', 'cost-optimization-metrics'))


class DecimalEncoder(json.JSONEncoder):
    """Custom encoder for DynamoDB Decimal types."""
    def default(self, obj):
        if isinstance(obj, Decimal):
            return float(obj)
        return super().default(obj)


def handler(event, context):
    """Main Lambda handler for API requests."""
    logger.info(f"Received event: {json.dumps(event)}")
    
    try:
        # Extract route information
        route_key = event.get('routeKey', '')
        http_method = event.get('requestContext', {}).get('http', {}).get('method', 'GET')
        path = event.get('rawPath', '')
        
        # Route to appropriate handler
        if '/api/overview' in path:
            return get_overview()
        elif '/api/rightsizing' in path:
            return get_rightsizing()
        elif '/api/snapshots' in path:
            return get_snapshots()
        elif '/api/scheduling' in path:
            return get_scheduling()
        elif '/api/costs' in path:
            return get_costs()
        elif '/api/refresh' in path and http_method == 'POST':
            return trigger_refresh()
        else:
            return response(404, {'error': 'Not found', 'path': path})
            
    except Exception as e:
        logger.error(f"Handler error: {str(e)}")
        return response(500, {'error': 'Internal server error', 'message': str(e)})


def get_overview():
    """Get dashboard overview metrics."""
    try:
        result = table.query(
            KeyConditionExpression=Key('pk').eq('OVERVIEW')
        )
        
        items = result.get('Items', [])
        if items:
            data = items[0].get('data', {})
            return response(200, {
                'totalMonthlyCost': data.get('total_monthly_cost', 0),
                'rightsizingOpportunities': data.get('rightsizing_count', 0),
                'potentialSavings': data.get('potential_savings', 0),
                'snapshotsToReview': data.get('snapshots_to_review', 0),
                'accountsMonitored': data.get('accounts_monitored', 1),
                'lastUpdated': data.get('last_updated', datetime.utcnow().isoformat())
            })
        else:
            return response(200, {
                'totalMonthlyCost': 0,
                'rightsizingOpportunities': 0,
                'potentialSavings': 0,
                'snapshotsToReview': 0,
                'accountsMonitored': 0,
                'lastUpdated': None,
                'message': 'No data available. Trigger a refresh to collect data.'
            })
            
    except Exception as e:
        logger.error(f"get_overview error: {str(e)}")
        return response(500, {'error': str(e)})


def get_rightsizing():
    """Get Compute Optimizer rightsizing recommendations."""
    try:
        result = table.query(
            KeyConditionExpression=Key('pk').eq('RIGHTSIZING')
        )
        
        recommendations = []
        for item in result.get('Items', []):
            recommendations.append({
                'instanceId': item.get('sk'),
                'currentType': item.get('current_type'),
                'recommendedType': item.get('recommended_type'),
                'monthlySavings': float(item.get('monthly_savings', 0)),
                'accountId': item.get('account_id'),
                'region': item.get('region'),
                'finding': item.get('finding')
            })
            
        return response(200, {
            'recommendations': recommendations,
            'totalCount': len(recommendations),
            'totalSavings': sum(r['monthlySavings'] for r in recommendations)
        })
        
    except Exception as e:
        logger.error(f"get_rightsizing error: {str(e)}")
        return response(500, {'error': str(e)})


def get_snapshots():
    """Get EBS snapshot analysis."""
    try:
        result = table.query(
            KeyConditionExpression=Key('pk').eq('SNAPSHOTS')
        )
        
        snapshots = []
        for item in result.get('Items', []):
            snapshots.append({
                'snapshotId': item.get('sk'),
                'volumeId': item.get('volume_id'),
                'sizeGb': int(item.get('size_gb', 0)),
                'ageInDays': int(item.get('age_days', 0)),
                'monthlyCost': float(item.get('monthly_cost', 0)),
                'accountId': item.get('account_id'),
                'region': item.get('region'),
                'status': item.get('status', 'unknown')
            })
            
        return response(200, {
            'snapshots': snapshots,
            'totalCount': len(snapshots),
            'totalMonthlyCost': sum(s['monthlyCost'] for s in snapshots),
            'oldSnapshots': len([s for s in snapshots if s['ageInDays'] > 90])
        })
        
    except Exception as e:
        logger.error(f"get_snapshots error: {str(e)}")
        return response(500, {'error': str(e)})


def get_scheduling():
    """Get instance scheduling data."""
    try:
        result = table.query(
            KeyConditionExpression=Key('pk').eq('SCHEDULING')
        )
        
        instances = []
        for item in result.get('Items', []):
            instances.append({
                'instanceId': item.get('sk'),
                'instanceType': item.get('instance_type'),
                'state': item.get('state'),
                'schedule': item.get('schedule'),
                'potentialSavings': float(item.get('potential_savings', 0)),
                'accountId': item.get('account_id'),
                'region': item.get('region'),
                'tags': item.get('tags', {})
            })
            
        return response(200, {
            'instances': instances,
            'totalCount': len(instances),
            'scheduledCount': len([i for i in instances if i.get('schedule')]),
            'potentialSavings': sum(i['potentialSavings'] for i in instances)
        })
        
    except Exception as e:
        logger.error(f"get_scheduling error: {str(e)}")
        return response(500, {'error': str(e)})


def get_costs():
    """Get cost breakdown by service and account."""
    try:
        result = table.query(
            KeyConditionExpression=Key('pk').eq('COSTS')
        )
        
        costs = []
        for item in result.get('Items', []):
            costs.append({
                'service': item.get('sk'),
                'cost': float(item.get('cost', 0)),
                'percentage': float(item.get('percentage', 0)),
                'trend': item.get('trend', 'stable'),
                'accountId': item.get('account_id')
            })
            
        return response(200, {
            'breakdown': costs,
            'totalCost': sum(c['cost'] for c in costs),
            'period': 'last-30-days'
        })
        
    except Exception as e:
        logger.error(f"get_costs error: {str(e)}")
        return response(500, {'error': str(e)})


def trigger_refresh():
    """Trigger a data refresh by invoking the data collector Lambda."""
    try:
        lambda_client = boto3.client('lambda')
        
        # Get the data collector function name
        function_name = os.environ.get('DATA_COLLECTOR_FUNCTION', 
                                        'cost-optimization-dashboard-prod-data-collector')
        
        # Invoke asynchronously
        lambda_client.invoke(
            FunctionName=function_name,
            InvocationType='Event',
            Payload=json.dumps({'manual_trigger': True})
        )
        
        return response(202, {
            'message': 'Data refresh triggered',
            'status': 'processing'
        })
        
    except Exception as e:
        logger.error(f"trigger_refresh error: {str(e)}")
        return response(500, {'error': str(e)})


def response(status_code: int, body: dict) -> dict:
    """Create API Gateway response."""
    return {
        'statusCode': status_code,
        'headers': {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        },
        'body': json.dumps(body, cls=DecimalEncoder)
    }
