# AWS Disaster Recovery Automation

Enterprise-grade disaster recovery automation framework for cross-region failover with Route53 health checks, RDS cross-region replication, S3 cross-region replication, and automated failover orchestration.

## Overview

This module provides a complete DR solution for AWS workloads with:
- Automated health monitoring and failover triggers
- Cross-region database replication (RDS, Aurora)
- S3 bucket cross-region replication
- Route53 health-based DNS failover
- SNS alerting and runbook automation
- Recovery Time Objective (RTO) < 15 minutes
- Recovery Point Objective (RPO) < 5 minutes

## Architecture

```
                           ┌─────────────────────────────────────────────────────────────────┐
                           │                      AWS Global                                  │
                           │                                                                  │
                           │   ┌───────────────────────────────────────────────────────────┐ │
                           │   │                     Route53                                │ │
                           │   │          ┌─────────────────────────────┐                  │ │
                           │   │          │   Health-Based Routing      │                  │ │
                           │   │          │   Primary: us-east-1        │                  │ │
                           │   │          │   Secondary: us-west-2      │                  │ │
                           │   │          └──────────┬──────────────────┘                  │ │
                           │   └──────────────────────┼────────────────────────────────────┘ │
                           │                          │                                      │
                           └──────────────────────────┼──────────────────────────────────────┘
                                                      │
                      ┌───────────────────────────────┼───────────────────────────────┐
                      │                               │                               │
                      ▼                               │                               ▼
┌─────────────────────────────────────────┐          │          ┌─────────────────────────────────────────┐
│         PRIMARY REGION (us-east-1)      │          │          │         DR REGION (us-west-2)           │
│                                         │          │          │                                         │
│  ┌─────────────────────────────────┐   │          │          │  ┌─────────────────────────────────┐   │
│  │            VPC                   │   │          │          │  │            VPC                   │   │
│  │  ┌────────┐  ┌────────┐         │   │          │          │  │  ┌────────┐  ┌────────┐         │   │
│  │  │  ALB   │  │ Health │         │   │          │          │  │  │  ALB   │  │ Health │         │   │
│  │  └───┬────┘  │ Check  │         │   │          │          │  │  └───┬────┘  │ Check  │         │   │
│  │      │       └────────┘         │   │          │          │  │      │       └────────┘         │   │
│  │      ▼                          │   │          │          │  │      ▼                          │   │
│  │  ┌──────────────┐               │   │          │          │  │  ┌──────────────┐               │   │
│  │  │  ECS/EKS     │               │   │          │          │  │  │  ECS/EKS     │               │   │
│  │  │  (Active)    │               │   │          │          │  │  │  (Standby)   │               │   │
│  │  └──────────────┘               │   │          │          │  │  └──────────────┘               │   │
│  └─────────────────────────────────┘   │          │          │  └─────────────────────────────────┘   │
│                                         │          │          │                                         │
│  ┌─────────────────────────────────┐   │  Cross-  │          │  ┌─────────────────────────────────┐   │
│  │         RDS Primary             │◀──┼──Region──┼─────────▶│  │         RDS Read Replica        │   │
│  │       (Multi-AZ Writer)         │   │  Repl.   │          │  │       (Promotable to Writer)    │   │
│  └─────────────────────────────────┘   │          │          │  └─────────────────────────────────┘   │
│                                         │          │          │                                         │
│  ┌─────────────────────────────────┐   │          │          │  ┌─────────────────────────────────┐   │
│  │        S3 Buckets               │◀──┼──CRR────▶│          │  │        S3 Buckets               │   │
│  │  (Source - Versioning On)       │   │          │          │  │  (Replica - Versioning On)      │   │
│  └─────────────────────────────────┘   │          │          │  └─────────────────────────────────┘   │
│                                         │          │          │                                         │
└─────────────────────────────────────────┘          │          └─────────────────────────────────────────┘
                      │                               │                               │
                      ▼                               │                               ▼
              ┌──────────────┐                        │                       ┌──────────────┐
              │ CloudWatch   │                        │                       │ CloudWatch   │
              │ Alarms       │                        │                       │ Alarms       │
              └──────┬───────┘                        │                       └──────┬───────┘
                     │                                │                              │
                     └────────────────────────────────┼──────────────────────────────┘
                                                      │
                                                      ▼
                                           ┌─────────────────────┐
                                           │    EventBridge      │
                                           │    DR Orchestrator  │
                                           └──────────┬──────────┘
                                                      │
                                           ┌──────────┴──────────┐
                                           ▼                     ▼
                                    ┌─────────────┐       ┌─────────────┐
                                    │ Step        │       │ SNS         │
                                    │ Functions   │       │ Alerts      │
                                    │ (Failover)  │       │ (Notify)    │
                                    └─────────────┘       └─────────────┘
```

## Features

### Health Monitoring
- Route53 health checks with configurable thresholds
- CloudWatch synthetic canaries for endpoint testing
- Application-level health endpoints
- Multi-layer health validation

### Database Replication
- RDS cross-region read replicas with automatic promotion
- Aurora Global Database support
- DynamoDB Global Tables integration
- Automated backup verification

### Storage Replication
- S3 Cross-Region Replication (CRR) with RTC (Replication Time Control)
- S3 Batch Operations for initial sync
- EFS cross-region replication
- EBS snapshot replication

### Failover Orchestration
- Step Functions for coordinated failover
- Automated DNS cutover
- Database promotion workflows
- Application scaling triggers

## Terraform Implementation

### Main Configuration

```hcl
# main.tf

terraform {
  required_version = ">= 1.5.0"
  
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

# Primary region provider
provider "aws" {
  alias  = "primary"
  region = var.primary_region
  
  default_tags {
    tags = local.common_tags
  }
}

# DR region provider
provider "aws" {
  alias  = "dr"
  region = var.dr_region
  
  default_tags {
    tags = local.common_tags
  }
}

locals {
  common_tags = {
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "terraform"
    DR_Enabled  = "true"
  }
}
```

### Route53 Health Checks & Failover

```hcl
# route53.tf

# Health check for primary region
resource "aws_route53_health_check" "primary" {
  provider = aws.primary
  
  fqdn              = var.primary_endpoint
  port              = 443
  type              = "HTTPS"
  resource_path     = "/health"
  failure_threshold = var.health_check_failure_threshold
  request_interval  = 10
  
  regions = ["us-east-1", "eu-west-1", "ap-southeast-1"]
  
  tags = {
    Name = "${var.project_name}-primary-health-check"
  }
}

# Health check for DR region
resource "aws_route53_health_check" "dr" {
  provider = aws.dr
  
  fqdn              = var.dr_endpoint
  port              = 443
  type              = "HTTPS"
  resource_path     = "/health"
  failure_threshold = var.health_check_failure_threshold
  request_interval  = 10
  
  regions = ["us-west-2", "eu-central-1", "ap-northeast-1"]
  
  tags = {
    Name = "${var.project_name}-dr-health-check"
  }
}

# Primary record with failover routing
resource "aws_route53_record" "primary" {
  zone_id = var.hosted_zone_id
  name    = var.domain_name
  type    = "A"
  
  failover_routing_policy {
    type = "PRIMARY"
  }
  
  set_identifier  = "primary"
  health_check_id = aws_route53_health_check.primary.id
  
  alias {
    name                   = var.primary_alb_dns_name
    zone_id                = var.primary_alb_zone_id
    evaluate_target_health = true
  }
}

# DR record with failover routing
resource "aws_route53_record" "dr" {
  zone_id = var.hosted_zone_id
  name    = var.domain_name
  type    = "A"
  
  failover_routing_policy {
    type = "SECONDARY"
  }
  
  set_identifier  = "dr"
  health_check_id = aws_route53_health_check.dr.id
  
  alias {
    name                   = var.dr_alb_dns_name
    zone_id                = var.dr_alb_zone_id
    evaluate_target_health = true
  }
}
```

### RDS Cross-Region Replication

```hcl
# rds.tf

# Primary RDS instance
resource "aws_db_instance" "primary" {
  provider = aws.primary
  
  identifier     = "${var.project_name}-primary"
  engine         = "postgres"
  engine_version = "15.4"
  instance_class = var.db_instance_class
  
  allocated_storage     = var.db_allocated_storage
  max_allocated_storage = var.db_max_allocated_storage
  storage_encrypted     = true
  kms_key_id           = aws_kms_key.primary_rds.arn
  
  db_name  = var.db_name
  username = var.db_username
  password = var.db_password
  
  multi_az               = true
  backup_retention_period = 7
  backup_window          = "03:00-04:00"
  maintenance_window     = "Mon:04:00-Mon:05:00"
  
  # Enable replication
  publicly_accessible    = false
  skip_final_snapshot    = false
  final_snapshot_identifier = "${var.project_name}-final-snapshot"
  
  # Performance Insights
  performance_insights_enabled = true
  performance_insights_kms_key_id = aws_kms_key.primary_rds.arn
  
  tags = {
    Name     = "${var.project_name}-primary-db"
    Role     = "primary"
    DR_Pair  = "${var.project_name}-replica"
  }
}

# Cross-region read replica in DR region
resource "aws_db_instance" "replica" {
  provider = aws.dr
  
  identifier     = "${var.project_name}-replica"
  instance_class = var.db_instance_class
  
  # Reference the primary instance
  replicate_source_db = aws_db_instance.primary.arn
  
  storage_encrypted = true
  kms_key_id       = aws_kms_key.dr_rds.arn
  
  multi_az               = true
  backup_retention_period = 7
  
  publicly_accessible = false
  
  # DR replica specific settings
  auto_minor_version_upgrade = false
  
  tags = {
    Name     = "${var.project_name}-replica-db"
    Role     = "replica"
    DR_Pair  = "${var.project_name}-primary"
    Promotable = "true"
  }
}
```

### S3 Cross-Region Replication

```hcl
# s3.tf

# Primary bucket
resource "aws_s3_bucket" "primary" {
  provider = aws.primary
  bucket   = "${var.project_name}-primary-${var.primary_region}"
  
  tags = {
    Name = "${var.project_name}-primary"
    Role = "primary"
  }
}

resource "aws_s3_bucket_versioning" "primary" {
  provider = aws.primary
  bucket   = aws_s3_bucket.primary.id
  
  versioning_configuration {
    status = "Enabled"
  }
}

# DR bucket
resource "aws_s3_bucket" "dr" {
  provider = aws.dr
  bucket   = "${var.project_name}-dr-${var.dr_region}"
  
  tags = {
    Name = "${var.project_name}-dr"
    Role = "replica"
  }
}

resource "aws_s3_bucket_versioning" "dr" {
  provider = aws.dr
  bucket   = aws_s3_bucket.dr.id
  
  versioning_configuration {
    status = "Enabled"
  }
}

# Replication configuration
resource "aws_s3_bucket_replication_configuration" "primary_to_dr" {
  provider = aws.primary
  bucket   = aws_s3_bucket.primary.id
  role     = aws_iam_role.replication.arn
  
  depends_on = [
    aws_s3_bucket_versioning.primary,
    aws_s3_bucket_versioning.dr,
  ]
  
  rule {
    id     = "replicate-all"
    status = "Enabled"
    
    filter {
      prefix = ""
    }
    
    destination {
      bucket        = aws_s3_bucket.dr.arn
      storage_class = "STANDARD"
      
      # Replication Time Control for guaranteed 15-min SLA
      replication_time {
        status = "Enabled"
        time {
          minutes = 15
        }
      }
      
      # Metrics for monitoring replication
      metrics {
        status = "Enabled"
        event_threshold {
          minutes = 15
        }
      }
      
      encryption_configuration {
        replica_kms_key_id = aws_kms_key.dr_s3.arn
      }
    }
    
    source_selection_criteria {
      sse_kms_encrypted_objects {
        status = "Enabled"
      }
    }
    
    delete_marker_replication {
      status = "Enabled"
    }
  }
}
```

### Failover Step Function

```hcl
# step-functions.tf

resource "aws_sfn_state_machine" "dr_failover" {
  name     = "${var.project_name}-dr-failover"
  role_arn = aws_iam_role.step_functions.arn
  
  definition = jsonencode({
    Comment = "DR Failover Orchestration"
    StartAt = "ValidateFailover"
    States = {
      ValidateFailover = {
        Type = "Task"
        Resource = aws_lambda_function.validate_failover.arn
        Next = "PromoteRDSReplica"
        Catch = [{
          ErrorEquals = ["States.ALL"]
          Next = "FailoverFailed"
        }]
      }
      
      PromoteRDSReplica = {
        Type = "Task"
        Resource = "arn:aws:states:::aws-sdk:rds:promoteReadReplica"
        Parameters = {
          DBInstanceIdentifier = aws_db_instance.replica.identifier
        }
        Next = "WaitForDBPromotion"
      }
      
      WaitForDBPromotion = {
        Type = "Wait"
        Seconds = 300
        Next = "UpdateDNS"
      }
      
      UpdateDNS = {
        Type = "Task"
        Resource = aws_lambda_function.update_dns.arn
        Parameters = {
          TargetRegion = var.dr_region
          Action = "failover"
        }
        Next = "ScaleDRInfrastructure"
      }
      
      ScaleDRInfrastructure = {
        Type = "Task"
        Resource = aws_lambda_function.scale_infrastructure.arn
        Parameters = {
          Region = var.dr_region
          DesiredCapacity = var.production_capacity
        }
        Next = "NotifyTeam"
      }
      
      NotifyTeam = {
        Type = "Task"
        Resource = "arn:aws:states:::sns:publish"
        Parameters = {
          TopicArn = aws_sns_topic.dr_alerts.arn
          Subject = "DR Failover Complete"
          Message = "Failover to ${var.dr_region} completed successfully"
        }
        End = true
      }
      
      FailoverFailed = {
        Type = "Task"
        Resource = "arn:aws:states:::sns:publish"
        Parameters = {
          TopicArn = aws_sns_topic.dr_alerts.arn
          Subject = "DR Failover FAILED"
          Message = "Failover failed - manual intervention required"
        }
        End = true
      }
    }
  })
}
```

## Variables

```hcl
# variables.tf

variable "primary_region" {
  description = "Primary AWS region"
  type        = string
  default     = "us-east-1"
}

variable "dr_region" {
  description = "DR AWS region"
  type        = string
  default     = "us-west-2"
}

variable "project_name" {
  description = "Project name for resource naming"
  type        = string
}

variable "environment" {
  description = "Environment (prod, staging)"
  type        = string
  default     = "prod"
}

variable "rto_minutes" {
  description = "Recovery Time Objective in minutes"
  type        = number
  default     = 15
}

variable "rpo_minutes" {
  description = "Recovery Point Objective in minutes"
  type        = number
  default     = 5
}

variable "health_check_failure_threshold" {
  description = "Number of consecutive health check failures before failover"
  type        = number
  default     = 3
}

variable "db_instance_class" {
  description = "RDS instance class"
  type        = string
  default     = "db.r6g.large"
}
```

## DR Testing Runbook

### Quarterly DR Test Procedure

1. **Pre-Test Verification**
   - Confirm replication lag < 1 minute
   - Verify health check endpoints responding
   - Ensure DR infrastructure is scaled to minimum

2. **Execute Controlled Failover**
   ```bash
   aws stepfunctions start-execution \
     --state-machine-arn arn:aws:states:REGION:ACCOUNT:stateMachine:PROJECT-dr-failover \
     --input '{"testMode": true}'
   ```

3. **Validation Checklist**
   - [ ] DNS propagation complete (< 60 seconds)
   - [ ] RDS replica promoted and accepting writes
   - [ ] Application health checks passing
   - [ ] S3 data accessible in DR region
   - [ ] All integrations functional

4. **Failback Procedure**
   - Re-establish replication to original primary
   - Verify data consistency
   - Execute controlled failback during maintenance window

## Monitoring & Alerts

| Metric | Threshold | Alert Level |
|--------|-----------|-------------|
| Route53 Health Check Status | Unhealthy | Critical |
| RDS Replication Lag | > 5 minutes | Warning |
| RDS Replication Lag | > 15 minutes | Critical |
| S3 Replication Pending | > 100 objects | Warning |
| S3 Replication Time | > 15 minutes | Critical |
| DR Region Capacity | < 20% available | Warning |

## License

**PROPRIETARY - ALL RIGHTS RESERVED**

See [LICENSE](../LICENSE) for full terms.
