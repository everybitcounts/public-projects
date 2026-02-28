# AWS Security Compliance Scanner

Automated security compliance scanning and remediation framework using AWS Config, Security Hub, GuardDuty, and custom Lambda-based auto-remediation for CIS, PCI-DSS, SOC2, and HIPAA compliance benchmarks.

## Overview

Enterprise security compliance automation featuring:
- Continuous compliance monitoring with AWS Config
- Centralized findings aggregation in Security Hub
- Threat detection via GuardDuty and Macie
- Automated remediation with Lambda and Step Functions
- Multi-account compliance dashboards
- Audit-ready reporting for CIS, PCI-DSS, SOC2, HIPAA

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                    AWS Security Compliance Scanner                                       │
└─────────────────────────────────────────────────────────────────────────────────────────────────────────┘
                                                    │
          ┌─────────────────────────────────────────┼─────────────────────────────────────────┐
          │                                         │                                         │
          ▼                                         ▼                                         ▼
┌───────────────────────┐             ┌───────────────────────┐             ┌───────────────────────┐
│      Detection        │             │      Aggregation      │             │      Response         │
│                       │             │                       │             │                       │
│  ┌─────────────────┐ │             │  ┌─────────────────┐ │             │  ┌─────────────────┐ │
│  │  AWS Config     │ │             │  │  Security Hub   │ │             │  │  EventBridge    │ │
│  │  ─────────────  │ │             │  │  ─────────────  │ │             │  │  ─────────────  │ │
│  │  • Config Rules │ │────────────▶│  │  • Findings    │ │────────────▶│  │  • Rules        │ │
│  │  • Conformance  │ │             │  │  • Standards   │ │             │  │  • Triggers     │ │
│  │    Packs        │ │             │  │  • Insights    │ │             │  │                 │ │
│  └─────────────────┘ │             │  └─────────────────┘ │             │  └────────┬────────┘ │
│                       │             │                       │             │           │          │
│  ┌─────────────────┐ │             │  ┌─────────────────┐ │             │           ▼          │
│  │  GuardDuty      │ │             │  │  Inspector      │ │             │  ┌─────────────────┐ │
│  │  ─────────────  │ │────────────▶│  │  ─────────────  │ │             │  │  Step Functions │ │
│  │  • Threat Intel │ │             │  │  • Vuln Scan   │ │             │  │  ─────────────  │ │
│  │  • Anomaly Det. │ │             │  │  • Container   │ │             │  │  • Remediation  │ │
│  │  • DNS Analysis │ │             │  │    Scanning    │ │             │  │    Workflows    │ │
│  └─────────────────┘ │             │  └─────────────────┘ │             │  │  • Approvals    │ │
│                       │             │                       │             │  │  • Rollbacks    │ │
│  ┌─────────────────┐ │             │                       │             │  └────────┬────────┘ │
│  │  Macie          │ │             │                       │             │           │          │
│  │  ─────────────  │ │────────────▶│                       │             │           ▼          │
│  │  • PII Detection│ │             │                       │             │  ┌─────────────────┐ │
│  │  • Data Class.  │ │             │                       │             │  │  Lambda         │ │
│  └─────────────────┘ │             │                       │             │  │  Remediators    │ │
│                       │             │                       │             │  │  ─────────────  │ │
│  ┌─────────────────┐ │             │                       │             │  │  • Auto-fix     │ │
│  │  Access Analyzer│ │             │                       │             │  │  • Quarantine   │ │
│  │  ─────────────  │ │────────────▶│                       │             │  │  • Rollback     │ │
│  │  • IAM Analysis │ │             │                       │             │  └─────────────────┘ │
│  │  • Cross-Account│ │             │                       │             │                       │
│  └─────────────────┘ │             │                       │             │                       │
└───────────────────────┘             └───────────────────────┘             └───────────────────────┘
                                                    │
                                                    ▼
                      ┌─────────────────────────────────────────────────────────┐
                      │                    Reporting & Alerting                  │
                      │                                                          │
                      │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
                      │  │  QuickSight  │  │  SNS/Slack   │  │  S3 Reports  │  │
                      │  │  Dashboards  │  │  Alerts      │  │  (Audit)     │  │
                      │  └──────────────┘  └──────────────┘  └──────────────┘  │
                      └─────────────────────────────────────────────────────────┘
```

## Compliance Standards Supported

| Standard | Description | Controls |
|----------|-------------|----------|
| **CIS AWS Foundations** | Center for Internet Security benchmarks | 49 controls |
| **AWS Foundational Security** | AWS security best practices | 200+ controls |
| **PCI DSS** | Payment Card Industry Data Security | 12 requirements |
| **SOC 2** | Service Organization Control | Trust principles |
| **HIPAA** | Health Insurance Portability | PHI protection |
| **NIST 800-53** | Federal security controls | 18 control families |

## Terraform Implementation

### Security Hub Configuration

```hcl
# security-hub.tf

terraform {
  required_version = ">= 1.5.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

# Enable Security Hub
resource "aws_securityhub_account" "main" {}

# Enable security standards
resource "aws_securityhub_standards_subscription" "cis" {
  standards_arn = "arn:aws:securityhub:${var.aws_region}::standards/cis-aws-foundations-benchmark/v/1.4.0"
  
  depends_on = [aws_securityhub_account.main]
}

resource "aws_securityhub_standards_subscription" "aws_foundational" {
  standards_arn = "arn:aws:securityhub:${var.aws_region}::standards/aws-foundational-security-best-practices/v/1.0.0"
  
  depends_on = [aws_securityhub_account.main]
}

resource "aws_securityhub_standards_subscription" "pci_dss" {
  count = var.enable_pci_dss ? 1 : 0
  
  standards_arn = "arn:aws:securityhub:${var.aws_region}::standards/pci-dss/v/3.2.1"
  
  depends_on = [aws_securityhub_account.main]
}

# Aggregation region for multi-account
resource "aws_securityhub_finding_aggregator" "main" {
  count = var.is_aggregation_account ? 1 : 0
  
  linking_mode = "ALL_REGIONS"
  
  depends_on = [aws_securityhub_account.main]
}

# Custom insights
resource "aws_securityhub_insight" "critical_findings" {
  name = "Critical Findings Last 7 Days"
  
  filters {
    severity_label {
      comparison = "EQUALS"
      value      = "CRITICAL"
    }
    
    created_at {
      date_range {
        unit  = "DAYS"
        value = 7
      }
    }
    
    workflow_status {
      comparison = "NOT_EQUALS"
      value      = "RESOLVED"
    }
  }
  
  group_by_attribute = "ResourceType"
  
  depends_on = [aws_securityhub_account.main]
}

resource "aws_securityhub_insight" "public_resources" {
  name = "Publicly Accessible Resources"
  
  filters {
    resource_details_other {
      key        = "publicAccess"
      comparison = "EQUALS"
      value      = "true"
    }
    
    workflow_status {
      comparison = "NOT_EQUALS"
      value      = "RESOLVED"
    }
  }
  
  group_by_attribute = "ResourceType"
  
  depends_on = [aws_securityhub_account.main]
}
```

### AWS Config Rules

```hcl
# config-rules.tf

# Config recorder (must be enabled first)
resource "aws_config_configuration_recorder" "main" {
  name     = "default"
  role_arn = aws_iam_role.config.arn
  
  recording_group {
    all_supported                 = true
    include_global_resource_types = true
  }
}

resource "aws_config_delivery_channel" "main" {
  name           = "default"
  s3_bucket_name = aws_s3_bucket.config.id
  sns_topic_arn  = aws_sns_topic.config_alerts.arn
  
  snapshot_delivery_properties {
    delivery_frequency = "TwentyFour_Hours"
  }
  
  depends_on = [aws_config_configuration_recorder.main]
}

resource "aws_config_configuration_recorder_status" "main" {
  name       = aws_config_configuration_recorder.main.name
  is_enabled = true
  
  depends_on = [aws_config_delivery_channel.main]
}

# CIS Conformance Pack
resource "aws_config_conformance_pack" "cis" {
  name = "cis-aws-foundations-benchmark"
  
  template_body = file("${path.module}/conformance-packs/cis-benchmark.yaml")
  
  depends_on = [aws_config_configuration_recorder_status.main]
}

# Custom Config Rules
resource "aws_config_config_rule" "s3_bucket_public_read_prohibited" {
  name = "s3-bucket-public-read-prohibited"
  
  source {
    owner             = "AWS"
    source_identifier = "S3_BUCKET_PUBLIC_READ_PROHIBITED"
  }
  
  depends_on = [aws_config_configuration_recorder_status.main]
}

resource "aws_config_config_rule" "ec2_imdsv2_check" {
  name        = "ec2-imdsv2-check"
  description = "Checks whether EC2 instances use IMDSv2"
  
  source {
    owner             = "AWS"
    source_identifier = "EC2_IMDSV2_CHECK"
  }
  
  depends_on = [aws_config_configuration_recorder_status.main]
}

resource "aws_config_config_rule" "encrypted_volumes" {
  name = "encrypted-volumes"
  
  source {
    owner             = "AWS"
    source_identifier = "ENCRYPTED_VOLUMES"
  }
  
  depends_on = [aws_config_configuration_recorder_status.main]
}

resource "aws_config_config_rule" "rds_storage_encrypted" {
  name = "rds-storage-encrypted"
  
  source {
    owner             = "AWS"
    source_identifier = "RDS_STORAGE_ENCRYPTED"
  }
  
  depends_on = [aws_config_configuration_recorder_status.main]
}

resource "aws_config_config_rule" "root_account_mfa" {
  name = "root-account-mfa-enabled"
  
  source {
    owner             = "AWS"
    source_identifier = "ROOT_ACCOUNT_MFA_ENABLED"
  }
  
  depends_on = [aws_config_configuration_recorder_status.main]
}

resource "aws_config_config_rule" "iam_password_policy" {
  name = "iam-password-policy"
  
  source {
    owner             = "AWS"
    source_identifier = "IAM_PASSWORD_POLICY"
  }
  
  input_parameters = jsonencode({
    RequireUppercaseCharacters = "true"
    RequireLowercaseCharacters = "true"
    RequireSymbols             = "true"
    RequireNumbers             = "true"
    MinimumPasswordLength      = "14"
    PasswordReusePrevention    = "24"
    MaxPasswordAge             = "90"
  })
  
  depends_on = [aws_config_configuration_recorder_status.main]
}

resource "aws_config_config_rule" "vpc_flow_logs" {
  name = "vpc-flow-logs-enabled"
  
  source {
    owner             = "AWS"
    source_identifier = "VPC_FLOW_LOGS_ENABLED"
  }
  
  depends_on = [aws_config_configuration_recorder_status.main]
}
```

### GuardDuty Configuration

```hcl
# guardduty.tf

resource "aws_guardduty_detector" "main" {
  enable = true
  
  datasources {
    s3_logs {
      enable = true
    }
    kubernetes {
      audit_logs {
        enable = true
      }
    }
    malware_protection {
      scan_ec2_instance_with_findings {
        ebs_volumes {
          enable = true
        }
      }
    }
  }
  
  finding_publishing_frequency = "FIFTEEN_MINUTES"
  
  tags = {
    Name = "${var.project_name}-guardduty"
  }
}

# Threat Intel feeds
resource "aws_guardduty_threatintelset" "custom" {
  count = var.custom_threat_intel_bucket != "" ? 1 : 0
  
  detector_id = aws_guardduty_detector.main.id
  name        = "custom-threat-intel"
  format      = "TXT"
  location    = "s3://${var.custom_threat_intel_bucket}/threat-intel.txt"
  activate    = true
}

# IP Set for trusted IPs
resource "aws_guardduty_ipset" "trusted" {
  count = length(var.trusted_ip_ranges) > 0 ? 1 : 0
  
  detector_id = aws_guardduty_detector.main.id
  name        = "trusted-ips"
  format      = "TXT"
  location    = "s3://${aws_s3_bucket.security.id}/trusted-ips.txt"
  activate    = true
}

# Filter to suppress known false positives
resource "aws_guardduty_filter" "suppress_internal" {
  name        = "suppress-internal-findings"
  detector_id = aws_guardduty_detector.main.id
  action      = "ARCHIVE"
  rank        = 1
  
  finding_criteria {
    criterion {
      field  = "service.resourceRole"
      equals = ["TARGET"]
    }
    criterion {
      field  = "resource.instanceDetails.tags.value"
      equals = ["internal-scanner"]
    }
  }
}
```

### Auto-Remediation Lambda Functions

```hcl
# remediation.tf

# Lambda function for auto-remediation
resource "aws_lambda_function" "remediate_public_s3" {
  filename         = data.archive_file.remediate_public_s3.output_path
  function_name    = "${var.project_name}-remediate-public-s3"
  role            = aws_iam_role.remediation.arn
  handler         = "index.handler"
  runtime         = "python3.11"
  timeout         = 60
  source_code_hash = data.archive_file.remediate_public_s3.output_base64sha256
  
  environment {
    variables = {
      SNS_TOPIC_ARN = aws_sns_topic.security_alerts.arn
    }
  }
  
  tags = {
    Purpose = "Security Remediation"
  }
}

data "archive_file" "remediate_public_s3" {
  type        = "zip"
  output_path = "${path.module}/lambda/remediate_public_s3.zip"
  
  source {
    content  = <<-EOF
      import boto3
      import json
      import os

      s3 = boto3.client('s3')
      sns = boto3.client('sns')

      def handler(event, context):
          """Remove public access from S3 bucket"""
          
          # Extract bucket name from Security Hub finding
          detail = event.get('detail', {})
          resources = detail.get('findings', [{}])[0].get('Resources', [])
          
          for resource in resources:
              if resource.get('Type') == 'AwsS3Bucket':
                  bucket_name = resource.get('Id', '').split(':')[-1]
                  
                  if bucket_name:
                      # Block all public access
                      s3.put_public_access_block(
                          Bucket=bucket_name,
                          PublicAccessBlockConfiguration={
                              'BlockPublicAcls': True,
                              'IgnorePublicAcls': True,
                              'BlockPublicPolicy': True,
                              'RestrictPublicBuckets': True
                          }
                      )
                      
                      # Notify
                      sns.publish(
                          TopicArn=os.environ['SNS_TOPIC_ARN'],
                          Subject=f'S3 Bucket Remediated: {bucket_name}',
                          Message=json.dumps({
                              'action': 'blocked_public_access',
                              'bucket': bucket_name,
                              'status': 'success'
                          })
                      )
                      
                      print(f'Remediated public access for bucket: {bucket_name}')
          
          return {'statusCode': 200}
    EOF
    filename = "index.py"
  }
}

# Lambda for unencrypted EBS remediation
resource "aws_lambda_function" "remediate_unencrypted_ebs" {
  filename         = data.archive_file.remediate_unencrypted_ebs.output_path
  function_name    = "${var.project_name}-remediate-unencrypted-ebs"
  role            = aws_iam_role.remediation.arn
  handler         = "index.handler"
  runtime         = "python3.11"
  timeout         = 300
  source_code_hash = data.archive_file.remediate_unencrypted_ebs.output_base64sha256
  
  environment {
    variables = {
      SNS_TOPIC_ARN = aws_sns_topic.security_alerts.arn
      KMS_KEY_ID    = aws_kms_key.ebs.id
    }
  }
}

data "archive_file" "remediate_unencrypted_ebs" {
  type        = "zip"
  output_path = "${path.module}/lambda/remediate_unencrypted_ebs.zip"
  
  source {
    content  = <<-EOF
      import boto3
      import os

      ec2 = boto3.client('ec2')
      sns = boto3.client('sns')

      def handler(event, context):
          """Create encrypted snapshot and notify for manual volume replacement"""
          
          detail = event.get('detail', {})
          volume_id = None
          
          for finding in detail.get('findings', []):
              for resource in finding.get('Resources', []):
                  if resource.get('Type') == 'AwsEc2Volume':
                      volume_id = resource.get('Id', '').split('/')[-1]
          
          if volume_id:
              # Create snapshot
              snapshot = ec2.create_snapshot(
                  VolumeId=volume_id,
                  Description=f'Encrypted backup of {volume_id}',
                  TagSpecifications=[{
                      'ResourceType': 'snapshot',
                      'Tags': [{'Key': 'Source', 'Value': volume_id}]
                  }]
              )
              
              # Copy with encryption
              ec2.copy_snapshot(
                  SourceRegion=os.environ['AWS_REGION'],
                  SourceSnapshotId=snapshot['SnapshotId'],
                  Encrypted=True,
                  KmsKeyId=os.environ['KMS_KEY_ID'],
                  Description=f'Encrypted copy of {volume_id}'
              )
              
              sns.publish(
                  TopicArn=os.environ['SNS_TOPIC_ARN'],
                  Subject=f'Unencrypted EBS Volume Detected: {volume_id}',
                  Message=f'Created encrypted snapshot. Manual volume replacement required for {volume_id}'
              )
          
          return {'statusCode': 200}
    EOF
    filename = "index.py"
  }
}

# IAM role for remediation lambdas
resource "aws_iam_role" "remediation" {
  name = "${var.project_name}-security-remediation"
  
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
}

resource "aws_iam_role_policy" "remediation" {
  name = "remediation-policy"
  role = aws_iam_role.remediation.id
  
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "s3:PutBucketPublicAccessBlock",
          "s3:GetBucketPublicAccessBlock",
        ]
        Resource = "*"
      },
      {
        Effect = "Allow"
        Action = [
          "ec2:CreateSnapshot",
          "ec2:CopySnapshot",
          "ec2:CreateTags",
        ]
        Resource = "*"
      },
      {
        Effect = "Allow"
        Action = [
          "kms:CreateGrant",
          "kms:Encrypt",
          "kms:Decrypt",
        ]
        Resource = aws_kms_key.ebs.arn
      },
      {
        Effect = "Allow"
        Action = [
          "sns:Publish",
        ]
        Resource = aws_sns_topic.security_alerts.arn
      },
      {
        Effect = "Allow"
        Action = [
          "logs:CreateLogGroup",
          "logs:CreateLogStream",
          "logs:PutLogEvents",
        ]
        Resource = "arn:aws:logs:*:*:*"
      }
    ]
  })
}
```

### EventBridge Rules for Auto-Remediation

```hcl
# eventbridge.tf

# Rule for public S3 bucket findings
resource "aws_cloudwatch_event_rule" "public_s3" {
  name        = "${var.project_name}-public-s3-finding"
  description = "Trigger remediation for public S3 bucket findings"
  
  event_pattern = jsonencode({
    source      = ["aws.securityhub"]
    detail-type = ["Security Hub Findings - Imported"]
    detail = {
      findings = {
        Compliance = {
          Status = ["FAILED"]
        }
        GeneratorId = [{
          prefix = "aws-foundational-security-best-practices/v/1.0.0/S3"
        }]
        Workflow = {
          Status = ["NEW"]
        }
      }
    }
  })
}

resource "aws_cloudwatch_event_target" "public_s3" {
  rule      = aws_cloudwatch_event_rule.public_s3.name
  target_id = "remediate-public-s3"
  arn       = aws_lambda_function.remediate_public_s3.arn
}

resource "aws_lambda_permission" "public_s3" {
  statement_id  = "AllowEventBridge"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.remediate_public_s3.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.public_s3.arn
}

# Rule for unencrypted EBS findings
resource "aws_cloudwatch_event_rule" "unencrypted_ebs" {
  name        = "${var.project_name}-unencrypted-ebs-finding"
  description = "Trigger remediation for unencrypted EBS volume findings"
  
  event_pattern = jsonencode({
    source      = ["aws.securityhub"]
    detail-type = ["Security Hub Findings - Imported"]
    detail = {
      findings = {
        Compliance = {
          Status = ["FAILED"]
        }
        GeneratorId = [{
          prefix = "aws-foundational-security-best-practices/v/1.0.0/EC2.3"
        }]
        Workflow = {
          Status = ["NEW"]
        }
      }
    }
  })
}

resource "aws_cloudwatch_event_target" "unencrypted_ebs" {
  rule      = aws_cloudwatch_event_rule.unencrypted_ebs.name
  target_id = "remediate-unencrypted-ebs"
  arn       = aws_lambda_function.remediate_unencrypted_ebs.arn
}

# Rule for GuardDuty high-severity findings
resource "aws_cloudwatch_event_rule" "guardduty_high" {
  name        = "${var.project_name}-guardduty-high"
  description = "Alert on high-severity GuardDuty findings"
  
  event_pattern = jsonencode({
    source      = ["aws.guardduty"]
    detail-type = ["GuardDuty Finding"]
    detail = {
      severity = [{ numeric = [">=", 7] }]
    }
  })
}

resource "aws_cloudwatch_event_target" "guardduty_high" {
  rule      = aws_cloudwatch_event_rule.guardduty_high.name
  target_id = "notify-security-team"
  arn       = aws_sns_topic.security_alerts.arn
}
```

## Compliance Dashboard

| Metric | Description | Target |
|--------|-------------|--------|
| Overall Compliance Score | Percentage of passing controls | > 95% |
| Critical Findings | Unresolved critical severity findings | 0 |
| Mean Time to Remediate | Average remediation time | < 24 hours |
| Auto-Remediation Rate | Percentage of auto-remediated findings | > 80% |
| Control Coverage | Controls with active monitoring | 100% |

## Security Best Practices Enforced

- No public S3 buckets
- All EBS volumes encrypted
- All RDS instances encrypted
- VPC Flow Logs enabled
- CloudTrail enabled in all regions
- IMDSv2 required for EC2
- Strong IAM password policies
- Root account MFA enabled
- No hardcoded credentials
- Security groups with least privilege

## License

**PROPRIETARY - ALL RIGHTS RESERVED**

See [LICENSE](../LICENSE) for full terms.
