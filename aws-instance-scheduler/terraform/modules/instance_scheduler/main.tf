/**
 * AWS Instance Scheduler Terraform Module
 * Deploys Lambda function, DynamoDB, and EventBridge for automated EC2 scheduling
 */

# ============================================
# Variables
# ============================================

variable "project_name" {
  description = "Name prefix for all resources"
  type        = string
  default     = "instance-scheduler"
}

variable "environment" {
  description = "Environment name (dev, staging, prod)"
  type        = string
  default     = "dev"
}

variable "schedules" {
  description = "Map of schedule definitions"
  type = map(object({
    description     = string
    start_cron      = string  # Cron for starting instances
    stop_cron       = string  # Cron for stopping instances
    timezone        = string
    enabled         = bool
  }))
  default = {
    dev-offhours = {
      description = "Stop at 6PM ET, Start at 8AM ET weekdays"
      start_cron  = "cron(0 12 ? * MON-FRI *)"  # 8AM ET = 12:00 UTC
      stop_cron   = "cron(0 22 ? * MON-FRI *)"  # 6PM ET = 22:00 UTC
      timezone    = "America/New_York"
      enabled     = true
    }
    test-offhours = {
      description = "Stop at 7PM ET, Start at 7AM ET weekdays"
      start_cron  = "cron(0 11 ? * MON-FRI *)"  # 7AM ET = 11:00 UTC
      stop_cron   = "cron(0 23 ? * MON-FRI *)"  # 7PM ET = 23:00 UTC
      timezone    = "America/New_York"
      enabled     = true
    }
  }
}

variable "tags" {
  description = "Tags to apply to all resources"
  type        = map(string)
  default     = {}
}

# ============================================
# Locals
# ============================================

locals {
  name_prefix = "${var.project_name}-${var.environment}"
  
  default_tags = merge(var.tags, {
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "terraform"
  })
}

# ============================================
# DynamoDB Table for Schedule Configurations
# ============================================

resource "aws_dynamodb_table" "schedules" {
  name         = "${local.name_prefix}-schedules"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "schedule_name"
  range_key    = "instance_id"

  attribute {
    name = "schedule_name"
    type = "S"
  }

  attribute {
    name = "instance_id"
    type = "S"
  }

  # GSI for querying by instance
  global_secondary_index {
    name            = "instance-index"
    hash_key        = "instance_id"
    range_key       = "schedule_name"
    projection_type = "ALL"
  }

  point_in_time_recovery {
    enabled = true
  }

  tags = local.default_tags
}

# ============================================
# IAM Role for Lambda
# ============================================

resource "aws_iam_role" "lambda_role" {
  name = "${local.name_prefix}-lambda-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole"
      Effect = "Allow"
      Principal = {
        Service = "lambda.amazonaws.com"
      }
    }]
  })

  tags = local.default_tags
}

resource "aws_iam_role_policy" "lambda_policy" {
  name = "${local.name_prefix}-lambda-policy"
  role = aws_iam_role.lambda_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "ec2:DescribeInstances",
          "ec2:DescribeTags",
          "ec2:StartInstances",
          "ec2:StopInstances"
        ]
        Resource = "*"
        Condition = {
          StringEquals = {
            "aws:ResourceTag/Schedulable" = "true"
          }
        }
      },
      {
        Effect = "Allow"
        Action = [
          "ec2:DescribeInstances",
          "ec2:DescribeTags"
        ]
        Resource = "*"
      },
      {
        Effect = "Allow"
        Action = [
          "dynamodb:GetItem",
          "dynamodb:Query",
          "dynamodb:Scan",
          "dynamodb:PutItem",
          "dynamodb:UpdateItem"
        ]
        Resource = [
          aws_dynamodb_table.schedules.arn,
          "${aws_dynamodb_table.schedules.arn}/index/*"
        ]
      },
      {
        Effect = "Allow"
        Action = [
          "logs:CreateLogGroup",
          "logs:CreateLogStream",
          "logs:PutLogEvents"
        ]
        Resource = "arn:aws:logs:*:*:*"
      },
      {
        Effect = "Allow"
        Action = [
          "sns:Publish"
        ]
        Resource = aws_sns_topic.notifications.arn
      }
    ]
  })
}

# ============================================
# SNS Topic for Notifications
# ============================================

resource "aws_sns_topic" "notifications" {
  name = "${local.name_prefix}-notifications"
  tags = local.default_tags
}

# ============================================
# Lambda Function
# ============================================

data "archive_file" "lambda_zip" {
  type        = "zip"
  output_path = "${path.module}/lambda.zip"

  source {
    content  = file("${path.module}/lambda/scheduler.py")
    filename = "scheduler.py"
  }
}

resource "aws_lambda_function" "scheduler" {
  filename         = data.archive_file.lambda_zip.output_path
  source_code_hash = data.archive_file.lambda_zip.output_base64sha256
  function_name    = "${local.name_prefix}-scheduler"
  role             = aws_iam_role.lambda_role.arn
  handler          = "scheduler.handler"
  runtime          = "python3.11"
  timeout          = 300
  memory_size      = 256

  environment {
    variables = {
      DYNAMODB_TABLE = aws_dynamodb_table.schedules.name
      SNS_TOPIC_ARN  = aws_sns_topic.notifications.arn
      LOG_LEVEL      = "INFO"
      ENVIRONMENT    = var.environment
    }
  }

  tags = local.default_tags
}

resource "aws_cloudwatch_log_group" "lambda_logs" {
  name              = "/aws/lambda/${aws_lambda_function.scheduler.function_name}"
  retention_in_days = 30
  tags              = local.default_tags
}

# ============================================
# EventBridge Rules for Each Schedule
# ============================================

# Start rules
resource "aws_cloudwatch_event_rule" "start_rules" {
  for_each = { for k, v in var.schedules : k => v if v.enabled }

  name                = "${local.name_prefix}-start-${each.key}"
  description         = "Start instances for ${each.key}: ${each.value.description}"
  schedule_expression = each.value.start_cron
  
  tags = local.default_tags
}

resource "aws_cloudwatch_event_target" "start_targets" {
  for_each = { for k, v in var.schedules : k => v if v.enabled }

  rule      = aws_cloudwatch_event_rule.start_rules[each.key].name
  target_id = "scheduler-lambda"
  arn       = aws_lambda_function.scheduler.arn

  input = jsonencode({
    schedule_name = each.key
    action        = "start"
    timezone      = each.value.timezone
  })
}

# Stop rules
resource "aws_cloudwatch_event_rule" "stop_rules" {
  for_each = { for k, v in var.schedules : k => v if v.enabled }

  name                = "${local.name_prefix}-stop-${each.key}"
  description         = "Stop instances for ${each.key}: ${each.value.description}"
  schedule_expression = each.value.stop_cron
  
  tags = local.default_tags
}

resource "aws_cloudwatch_event_target" "stop_targets" {
  for_each = { for k, v in var.schedules : k => v if v.enabled }

  rule      = aws_cloudwatch_event_rule.stop_rules[each.key].name
  target_id = "scheduler-lambda"
  arn       = aws_lambda_function.scheduler.arn

  input = jsonencode({
    schedule_name = each.key
    action        = "stop"
    timezone      = each.value.timezone
  })
}

# Lambda permissions for EventBridge
resource "aws_lambda_permission" "allow_eventbridge_start" {
  for_each = { for k, v in var.schedules : k => v if v.enabled }

  statement_id  = "AllowEventBridgeStart-${each.key}"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.scheduler.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.start_rules[each.key].arn
}

resource "aws_lambda_permission" "allow_eventbridge_stop" {
  for_each = { for k, v in var.schedules : k => v if v.enabled }

  statement_id  = "AllowEventBridgeStop-${each.key}"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.scheduler.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.stop_rules[each.key].arn
}

# ============================================
# Outputs
# ============================================

output "lambda_function_name" {
  description = "Name of the scheduler Lambda function"
  value       = aws_lambda_function.scheduler.function_name
}

output "lambda_function_arn" {
  description = "ARN of the scheduler Lambda function"
  value       = aws_lambda_function.scheduler.arn
}

output "dynamodb_table_name" {
  description = "Name of the DynamoDB schedules table"
  value       = aws_dynamodb_table.schedules.name
}

output "sns_topic_arn" {
  description = "ARN of the SNS notifications topic"
  value       = aws_sns_topic.notifications.arn
}

output "schedules_configured" {
  description = "List of configured schedules"
  value       = [for k, v in var.schedules : k if v.enabled]
}
