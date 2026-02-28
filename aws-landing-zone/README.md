# AWS Multi-Account Landing Zone

Enterprise-grade AWS multi-account architecture using AWS Control Tower, Organizations, and Service Control Policies (SCPs) for centralized governance, security guardrails, and automated account provisioning.

## Overview

Production-ready landing zone implementation featuring:
- AWS Control Tower for automated account vending
- Organizational Units (OUs) with hierarchical governance
- Service Control Policies (SCPs) for preventive guardrails
- Centralized logging and security accounts
- Network architecture with Transit Gateway
- Automated account baseline configuration
- Cost allocation and chargeback tagging

## Architecture

```
                                        ┌─────────────────────────────────────┐
                                        │         Management Account          │
                                        │                                     │
                                        │  ┌─────────────────────────────────┐│
                                        │  │     AWS Control Tower            ││
                                        │  │     AWS Organizations            ││
                                        │  │     Service Control Policies     ││
                                        │  │     AWS SSO / Identity Center    ││
                                        │  └─────────────────────────────────┘│
                                        └─────────────────┬───────────────────┘
                                                          │
              ┌───────────────────────────────────────────┼───────────────────────────────────────────┐
              │                                           │                                           │
              ▼                                           ▼                                           ▼
┌─────────────────────────────┐           ┌─────────────────────────────┐           ┌─────────────────────────────┐
│     Security OU             │           │     Infrastructure OU       │           │     Workloads OU            │
│                             │           │                             │           │                             │
│ ┌─────────────────────────┐ │           │ ┌─────────────────────────┐ │           │ ┌─────────────────────────┐ │
│ │   Security Account      │ │           │ │   Network Account       │ │           │ │   Production OU         │ │
│ │   ─────────────────     │ │           │ │   ─────────────────     │ │           │ │                         │ │
│ │   • Security Hub        │ │           │ │   • Transit Gateway     │ │           │ │   ┌────────────────┐   │ │
│ │   • GuardDuty           │ │           │ │   • Direct Connect      │ │           │ │   │ Prod Account 1 │   │ │
│ │   • Config Aggregator   │ │           │ │   • VPN Connections     │ │           │ │   └────────────────┘   │ │
│ │   • Inspector           │ │           │ │   • Route53 Resolver    │ │           │ │   ┌────────────────┐   │ │
│ │                         │ │           │ │   • Firewall Manager    │ │           │ │   │ Prod Account 2 │   │ │
│ └─────────────────────────┘ │           │ └─────────────────────────┘ │           │ │   └────────────────┘   │ │
│                             │           │                             │           │ └─────────────────────────┘ │
│ ┌─────────────────────────┐ │           │ ┌─────────────────────────┐ │           │ ┌─────────────────────────┐ │
│ │   Log Archive Account   │ │           │ │   Shared Services       │ │           │ │   Staging OU            │ │
│ │   ─────────────────     │ │           │ │   ─────────────────     │ │           │ │                         │ │
│ │   • CloudTrail Logs     │ │           │ │   • CI/CD Tools         │ │           │ │   ┌────────────────┐   │ │
│ │   • Config Logs         │ │           │ │   • Container Registry  │ │           │ │   │ Staging Account│   │ │
│ │   • VPC Flow Logs       │ │           │ │   • Artifact Storage    │ │           │ │   └────────────────┘   │ │
│ │   • Access Logs         │ │           │ │   • Monitoring          │ │           │ └─────────────────────────┘ │
│ │                         │ │           │ │                         │ │           │ ┌─────────────────────────┐ │
│ └─────────────────────────┘ │           │ └─────────────────────────┘ │           │ │   Development OU        │ │
│                             │           │                             │           │ │                         │ │
│ ┌─────────────────────────┐ │           │                             │           │ │   ┌────────────────┐   │ │
│ │   Audit Account         │ │           │                             │           │ │   │ Dev Account 1  │   │ │
│ │   ─────────────────     │ │           │                             │           │ │   └────────────────┘   │ │
│ │   • Access Analyzer     │ │           │                             │           │ │   ┌────────────────┐   │ │
│ │   • IAM Audit           │ │           │                             │           │ │   │ Dev Account 2  │   │ │
│ │   • Compliance Reports  │ │           │                             │           │ │   └────────────────┘   │ │
│ └─────────────────────────┘ │           │                             │           │ └─────────────────────────┘ │
└─────────────────────────────┘           └─────────────────────────────┘           └─────────────────────────────┘
```

## Organizational Units Structure

```
Root
├── Security OU
│   ├── Security Account (security tools aggregation)
│   ├── Log Archive Account (centralized logging)
│   └── Audit Account (compliance and access review)
│
├── Infrastructure OU
│   ├── Network Account (shared networking)
│   └── Shared Services Account (CI/CD, artifacts)
│
├── Workloads OU
│   ├── Production OU
│   │   └── [Production Accounts]
│   ├── Staging OU
│   │   └── [Staging Accounts]
│   └── Development OU
│       └── [Development Accounts]
│
└── Sandbox OU
    └── [Sandbox Accounts] (isolated experimentation)
```

## Terraform Implementation

### Organizations Structure

```hcl
# organizations.tf

terraform {
  required_version = ">= 1.5.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

# AWS Organization
resource "aws_organizations_organization" "main" {
  feature_set = "ALL"
  
  enabled_policy_types = [
    "SERVICE_CONTROL_POLICY",
    "TAG_POLICY",
    "BACKUP_POLICY",
  ]
  
  aws_service_access_principals = [
    "cloudtrail.amazonaws.com",
    "config.amazonaws.com",
    "ram.amazonaws.com",
    "sso.amazonaws.com",
    "securityhub.amazonaws.com",
    "guardduty.amazonaws.com",
    "access-analyzer.amazonaws.com",
    "macie.amazonaws.com",
    "inspector2.amazonaws.com",
    "account.amazonaws.com",
    "controltower.amazonaws.com",
  ]
}

# Security OU
resource "aws_organizations_organizational_unit" "security" {
  name      = "Security"
  parent_id = aws_organizations_organization.main.roots[0].id
}

# Infrastructure OU
resource "aws_organizations_organizational_unit" "infrastructure" {
  name      = "Infrastructure"
  parent_id = aws_organizations_organization.main.roots[0].id
}

# Workloads OU
resource "aws_organizations_organizational_unit" "workloads" {
  name      = "Workloads"
  parent_id = aws_organizations_organization.main.roots[0].id
}

# Production OU (under Workloads)
resource "aws_organizations_organizational_unit" "production" {
  name      = "Production"
  parent_id = aws_organizations_organizational_unit.workloads.id
}

# Staging OU (under Workloads)
resource "aws_organizations_organizational_unit" "staging" {
  name      = "Staging"
  parent_id = aws_organizations_organizational_unit.workloads.id
}

# Development OU (under Workloads)
resource "aws_organizations_organizational_unit" "development" {
  name      = "Development"
  parent_id = aws_organizations_organizational_unit.workloads.id
}

# Sandbox OU
resource "aws_organizations_organizational_unit" "sandbox" {
  name      = "Sandbox"
  parent_id = aws_organizations_organization.main.roots[0].id
}
```

### Service Control Policies

```hcl
# scp.tf

# Deny leaving organization
resource "aws_organizations_policy" "deny_leave_org" {
  name        = "DenyLeaveOrganization"
  description = "Prevent accounts from leaving the organization"
  type        = "SERVICE_CONTROL_POLICY"
  
  content = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "DenyLeaveOrganization"
        Effect    = "Deny"
        Action    = "organizations:LeaveOrganization"
        Resource  = "*"
      }
    ]
  })
}

# Deny root account usage
resource "aws_organizations_policy" "deny_root" {
  name        = "DenyRootAccountUsage"
  description = "Deny most actions for root user"
  type        = "SERVICE_CONTROL_POLICY"
  
  content = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "DenyRootActions"
        Effect    = "Deny"
        Action    = "*"
        Resource  = "*"
        Condition = {
          StringLike = {
            "aws:PrincipalArn" = "arn:aws:iam::*:root"
          }
        }
      }
    ]
  })
}

# Enforce encryption
resource "aws_organizations_policy" "require_encryption" {
  name        = "RequireEncryption"
  description = "Require encryption for data at rest"
  type        = "SERVICE_CONTROL_POLICY"
  
  content = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "DenyUnencryptedS3"
        Effect    = "Deny"
        Action    = "s3:PutObject"
        Resource  = "*"
        Condition = {
          Null = {
            "s3:x-amz-server-side-encryption" = "true"
          }
        }
      },
      {
        Sid       = "DenyUnencryptedEBS"
        Effect    = "Deny"
        Action    = "ec2:CreateVolume"
        Resource  = "*"
        Condition = {
          Bool = {
            "ec2:Encrypted" = "false"
          }
        }
      },
      {
        Sid       = "DenyUnencryptedRDS"
        Effect    = "Deny"
        Action    = [
          "rds:CreateDBInstance",
          "rds:CreateDBCluster"
        ]
        Resource  = "*"
        Condition = {
          Bool = {
            "rds:StorageEncrypted" = "false"
          }
        }
      }
    ]
  })
}

# Restrict regions
resource "aws_organizations_policy" "region_restriction" {
  name        = "RestrictRegions"
  description = "Restrict actions to approved regions"
  type        = "SERVICE_CONTROL_POLICY"
  
  content = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "DenyUnapprovedRegions"
        Effect    = "Deny"
        NotAction = [
          "iam:*",
          "organizations:*",
          "support:*",
          "sts:*",
          "cloudfront:*",
          "route53:*",
          "waf:*",
          "wafv2:*",
          "shield:*"
        ]
        Resource  = "*"
        Condition = {
          StringNotEquals = {
            "aws:RequestedRegion" = var.approved_regions
          }
        }
      }
    ]
  })
}

# Production restrictions
resource "aws_organizations_policy" "production_guardrails" {
  name        = "ProductionGuardrails"
  description = "Additional restrictions for production accounts"
  type        = "SERVICE_CONTROL_POLICY"
  
  content = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "DenyPublicS3"
        Effect    = "Deny"
        Action    = [
          "s3:PutBucketPublicAccessBlock",
          "s3:DeletePublicAccessBlock"
        ]
        Resource  = "*"
        Condition = {
          Bool = {
            "s3:PublicAccessBlockConfiguration" = "false"
          }
        }
      },
      {
        Sid       = "RequireIMDSv2"
        Effect    = "Deny"
        Action    = "ec2:RunInstances"
        Resource  = "arn:aws:ec2:*:*:instance/*"
        Condition = {
          StringNotEquals = {
            "ec2:MetadataHttpTokens" = "required"
          }
        }
      },
      {
        Sid       = "DenyPublicRDS"
        Effect    = "Deny"
        Action    = [
          "rds:CreateDBInstance",
          "rds:ModifyDBInstance"
        ]
        Resource  = "*"
        Condition = {
          Bool = {
            "rds:PubliclyAccessible" = "true"
          }
        }
      }
    ]
  })
}

# Attach SCPs to OUs
resource "aws_organizations_policy_attachment" "deny_leave_root" {
  policy_id = aws_organizations_policy.deny_leave_org.id
  target_id = aws_organizations_organization.main.roots[0].id
}

resource "aws_organizations_policy_attachment" "encryption_workloads" {
  policy_id = aws_organizations_policy.require_encryption.id
  target_id = aws_organizations_organizational_unit.workloads.id
}

resource "aws_organizations_policy_attachment" "production_guardrails" {
  policy_id = aws_organizations_policy.production_guardrails.id
  target_id = aws_organizations_organizational_unit.production.id
}

resource "aws_organizations_policy_attachment" "region_restriction" {
  policy_id = aws_organizations_policy.region_restriction.id
  target_id = aws_organizations_organization.main.roots[0].id
}
```

### Account Factory

```hcl
# account-factory.tf

# Account vending machine using Control Tower Account Factory
module "account_factory" {
  source = "./modules/account-factory"
  
  for_each = var.accounts_to_create
  
  account_name  = each.key
  account_email = each.value.email
  ou_id         = each.value.ou_id
  
  sso_user_email     = each.value.admin_email
  sso_user_first_name = each.value.admin_first_name
  sso_user_last_name  = each.value.admin_last_name
  
  tags = merge(local.common_tags, each.value.tags)
}

# Account baseline module (applied to all accounts)
module "account_baseline" {
  source = "./modules/account-baseline"
  
  providers = {
    aws = aws.member_account
  }
  
  for_each = module.account_factory
  
  log_archive_bucket = module.log_archive.bucket_name
  security_account_id = var.security_account_id
  
  enable_guardduty   = true
  enable_securityhub = true
  enable_config      = true
  enable_cloudtrail  = true
  
  tags = local.common_tags
}
```

### Account Baseline Module

```hcl
# modules/account-baseline/main.tf

terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

# Enable EBS encryption by default
resource "aws_ebs_encryption_by_default" "enabled" {
  enabled = true
}

# Default EBS encryption key
resource "aws_ebs_default_kms_key" "default" {
  key_arn = aws_kms_key.ebs.arn
}

resource "aws_kms_key" "ebs" {
  description             = "Default EBS encryption key"
  deletion_window_in_days = 7
  enable_key_rotation     = true
  
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "Enable IAM User Permissions"
        Effect = "Allow"
        Principal = {
          AWS = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:root"
        }
        Action   = "kms:*"
        Resource = "*"
      },
      {
        Sid    = "Allow EC2 Service"
        Effect = "Allow"
        Principal = {
          Service = "ec2.amazonaws.com"
        }
        Action = [
          "kms:Encrypt",
          "kms:Decrypt",
          "kms:ReEncrypt*",
          "kms:GenerateDataKey*",
          "kms:CreateGrant",
          "kms:DescribeKey"
        ]
        Resource = "*"
      }
    ]
  })
  
  tags = var.tags
}

# S3 Block Public Access (account level)
resource "aws_s3_account_public_access_block" "block" {
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# IAM Password Policy
resource "aws_iam_account_password_policy" "strict" {
  minimum_password_length        = 14
  require_lowercase_characters   = true
  require_uppercase_characters   = true
  require_numbers               = true
  require_symbols               = true
  allow_users_to_change_password = true
  max_password_age              = 90
  password_reuse_prevention     = 24
}

# AWS Config
resource "aws_config_configuration_recorder" "main" {
  count = var.enable_config ? 1 : 0
  
  name     = "default"
  role_arn = aws_iam_role.config[0].arn
  
  recording_group {
    all_supported                 = true
    include_global_resource_types = true
  }
}

resource "aws_config_delivery_channel" "main" {
  count = var.enable_config ? 1 : 0
  
  name           = "default"
  s3_bucket_name = var.log_archive_bucket
  s3_key_prefix  = "config/${data.aws_caller_identity.current.account_id}"
  
  depends_on = [aws_config_configuration_recorder.main]
}

resource "aws_config_configuration_recorder_status" "main" {
  count = var.enable_config ? 1 : 0
  
  name       = aws_config_configuration_recorder.main[0].name
  is_enabled = true
  
  depends_on = [aws_config_delivery_channel.main]
}

# CloudTrail
resource "aws_cloudtrail" "main" {
  count = var.enable_cloudtrail ? 1 : 0
  
  name                          = "org-trail"
  s3_bucket_name               = var.log_archive_bucket
  s3_key_prefix                = "cloudtrail/${data.aws_caller_identity.current.account_id}"
  include_global_service_events = true
  is_multi_region_trail        = true
  enable_log_file_validation   = true
  
  is_organization_trail = false  # Org trail is in management account
  
  event_selector {
    read_write_type           = "All"
    include_management_events = true
    
    data_resource {
      type   = "AWS::S3::Object"
      values = ["arn:aws:s3"]
    }
  }
  
  tags = var.tags
}

# GuardDuty
resource "aws_guardduty_detector" "main" {
  count = var.enable_guardduty ? 1 : 0
  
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
  }
}

# Security Hub
resource "aws_securityhub_account" "main" {
  count = var.enable_securityhub ? 1 : 0
}

# VPC Flow Logs role
resource "aws_iam_role" "vpc_flow_logs" {
  name = "vpc-flow-logs-role"
  
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole"
      Effect = "Allow"
      Principal = {
        Service = "vpc-flow-logs.amazonaws.com"
      }
    }]
  })
  
  tags = var.tags
}

# Default security group rules (deny all)
resource "aws_default_security_group" "default" {
  vpc_id = aws_default_vpc.default.id
  
  # Remove all default rules by not specifying ingress or egress
}

resource "aws_default_vpc" "default" {
  tags = {
    Name = "Default VPC - DO NOT USE"
  }
}

data "aws_caller_identity" "current" {}
```

### Transit Gateway Network

```hcl
# network.tf (in Network Account)

# Transit Gateway
resource "aws_ec2_transit_gateway" "main" {
  description = "Organization Transit Gateway"
  
  amazon_side_asn                 = 64512
  auto_accept_shared_attachments  = "enable"
  default_route_table_association = "disable"
  default_route_table_propagation = "disable"
  dns_support                     = "enable"
  vpn_ecmp_support               = "enable"
  
  tags = {
    Name = "${var.project_name}-tgw"
  }
}

# Share TGW with organization
resource "aws_ram_resource_share" "tgw" {
  name                      = "transit-gateway-share"
  allow_external_principals = false
}

resource "aws_ram_resource_association" "tgw" {
  resource_arn       = aws_ec2_transit_gateway.main.arn
  resource_share_arn = aws_ram_resource_share.tgw.arn
}

resource "aws_ram_principal_association" "org" {
  principal          = aws_organizations_organization.main.arn
  resource_share_arn = aws_ram_resource_share.tgw.arn
}

# Route tables for different traffic types
resource "aws_ec2_transit_gateway_route_table" "production" {
  transit_gateway_id = aws_ec2_transit_gateway.main.id
  
  tags = {
    Name = "production-routes"
  }
}

resource "aws_ec2_transit_gateway_route_table" "non_production" {
  transit_gateway_id = aws_ec2_transit_gateway.main.id
  
  tags = {
    Name = "non-production-routes"
  }
}

resource "aws_ec2_transit_gateway_route_table" "shared_services" {
  transit_gateway_id = aws_ec2_transit_gateway.main.id
  
  tags = {
    Name = "shared-services-routes"
  }
}
```

## Variables

```hcl
# variables.tf

variable "approved_regions" {
  description = "List of approved AWS regions"
  type        = list(string)
  default     = ["us-east-1", "us-west-2", "eu-west-1"]
}

variable "security_account_email" {
  description = "Email for security account"
  type        = string
}

variable "log_archive_account_email" {
  description = "Email for log archive account"
  type        = string
}

variable "network_account_email" {
  description = "Email for network account"
  type        = string
}

variable "accounts_to_create" {
  description = "Map of accounts to create"
  type = map(object({
    email            = string
    ou_id            = string
    admin_email      = string
    admin_first_name = string
    admin_last_name  = string
    tags             = map(string)
  }))
  default = {}
}

variable "enable_control_tower" {
  description = "Enable AWS Control Tower"
  type        = bool
  default     = true
}
```

## Guardrails Summary

| Guardrail | Type | Scope | Description |
|-----------|------|-------|-------------|
| Deny Leave Org | SCP | Root | Prevent accounts from leaving |
| Deny Root Usage | SCP | Root | Block root user actions |
| Require Encryption | SCP | Workloads | Enforce data encryption |
| Region Restriction | SCP | Root | Limit allowed regions |
| Production Guardrails | SCP | Production OU | No public resources |
| Sandbox Limits | SCP | Sandbox OU | Budget and service limits |

## License

**PROPRIETARY - ALL RIGHTS RESERVED**

See [LICENSE](../LICENSE) for full terms.
