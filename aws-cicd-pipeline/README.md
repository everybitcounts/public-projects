# AWS CI/CD Pipeline Infrastructure

Production-grade CI/CD pipeline infrastructure using AWS CodePipeline, CodeBuild, CodeDeploy, and ECR with GitOps patterns, blue-green deployments, and multi-account promotion workflows.

## Overview

Enterprise CI/CD platform featuring:
- Multi-stage pipelines with manual approvals
- Cross-account deployment workflows
- Blue-green and canary deployments
- Container image scanning and signing
- Infrastructure as Code deployments
- Automated rollback capabilities
- Comprehensive audit logging

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                        CI/CD Pipeline Architecture                                          │
└─────────────────────────────────────────────────────────────────────────────────────────────────────────────┘

                                              Source
                                                │
                                                ▼
┌─────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                         Shared Services Account                                              │
│                                                                                                              │
│   ┌─────────────────────────────────────────────────────────────────────────────────────────────────────┐   │
│   │                                          CodePipeline                                                │   │
│   │                                                                                                      │   │
│   │   ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐     │   │
│   │   │  Source  │───▶│  Build   │───▶│  Test    │───▶│ Security │───▶│ Staging  │───▶│   Prod   │     │   │
│   │   │ (GitHub) │    │(CodeBuild│    │(CodeBuild│    │  Scan    │    │ Deploy   │    │  Deploy  │     │   │
│   │   └──────────┘    └──────────┘    └──────────┘    └──────────┘    └──────────┘    └──────────┘     │   │
│   │        │               │               │               │               │               │            │   │
│   │        ▼               ▼               ▼               ▼               │               │            │   │
│   │   ┌──────────┐   ┌──────────┐   ┌──────────┐   ┌──────────┐          │               │            │   │
│   │   │Webhook   │   │ ECR      │   │Test      │   │Inspector │          │     Manual    │            │   │
│   │   │Trigger   │   │ Push     │   │Reports   │   │Findings  │          │    Approval   │            │   │
│   │   └──────────┘   └──────────┘   └──────────┘   └──────────┘          │               │            │   │
│   │                                                                       ▼               ▼            │   │
│   └───────────────────────────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                                              │
│   ┌────────────────────────────────────────┐   ┌────────────────────────────────────────┐                  │
│   │              ECR                        │   │           Artifact Store               │                  │
│   │  ┌────────────────────────────────────┐│   │  ┌────────────────────────────────────┐│                  │
│   │  │ Container Registry                 ││   │  │ S3 Bucket (Encrypted)              ││                  │
│   │  │ - Image Scanning                   ││   │  │ - Build Artifacts                  ││                  │
│   │  │ - Lifecycle Policies               ││   │  │ - Terraform Plans                  ││                  │
│   │  │ - Cross-Account Access             ││   │  │ - Test Reports                     ││                  │
│   │  └────────────────────────────────────┘│   │  └────────────────────────────────────┘│                  │
│   └────────────────────────────────────────┘   └────────────────────────────────────────┘                  │
│                                                                                                              │
└──────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
                            │                                                          │
                            │ Assume Role                                              │ Assume Role
                            ▼                                                          ▼
┌───────────────────────────────────────────────────┐     ┌───────────────────────────────────────────────────┐
│              Staging Account                       │     │              Production Account                   │
│                                                    │     │                                                    │
│   ┌──────────────────────────────────────────────┐│     │   ┌──────────────────────────────────────────────┐│
│   │                 ECS Cluster                   ││     │   │                 ECS Cluster                   ││
│   │                                               ││     │   │                                               ││
│   │   ┌─────────┐  ┌─────────┐                   ││     │   │   ┌─────────┐  ┌─────────┐                   ││
│   │   │ Service │  │ Service │                   ││     │   │   │Service  │  │Service  │                   ││
│   │   │ (Blue)  │  │ (Green) │                   ││     │   │   │(Blue)   │  │(Green)  │                   ││
│   │   └─────────┘  └─────────┘                   ││     │   │   └─────────┘  └─────────┘                   ││
│   │                                               ││     │   │                                               ││
│   │   ┌───────────────────────────────────────┐  ││     │   │   ┌───────────────────────────────────────┐  ││
│   │   │           CodeDeploy                   │  ││     │   │   │           CodeDeploy                   │  ││
│   │   │       (Blue-Green / Canary)            │  ││     │   │   │       (Blue-Green / Canary)            │  ││
│   │   └───────────────────────────────────────┘  ││     │   │   └───────────────────────────────────────┘  ││
│   └──────────────────────────────────────────────┘│     │   └──────────────────────────────────────────────┘│
│                                                    │     │                                                    │
└───────────────────────────────────────────────────┘     └───────────────────────────────────────────────────┘
```

## Features

### Pipeline Stages

| Stage | Purpose | Actions |
|-------|---------|---------|
| **Source** | Code checkout | GitHub/CodeCommit webhook trigger |
| **Build** | Compile and package | Docker build, unit tests, linting |
| **Test** | Integration testing | Run test suites, generate reports |
| **Security** | Vulnerability scanning | Container scan, SAST, dependency check |
| **Staging** | Pre-production deployment | Blue-green deploy, smoke tests |
| **Approval** | Manual gate | SNS notification, manual approval |
| **Production** | Production deployment | Canary/Blue-green with auto-rollback |

### Deployment Strategies

```yaml
strategies:
  blue_green:
    description: "Full traffic shift with instant rollback capability"
    traffic_shift: "AllAtOnce"
    health_check_wait: 300
    termination_wait: 3600
    
  canary:
    description: "Gradual traffic shift with automated rollback"
    intervals:
      - 10%  # Initial canary
      - 5min # Wait
      - 50%  # Expand
      - 5min # Wait
      - 100% # Full deployment
    alarm_rollback: true
    
  linear:
    description: "Linear traffic increase over time"
    traffic_shift: "Linear10PercentEvery3Minutes"
    alarm_rollback: true
```

## Terraform Implementation

### CodePipeline

```hcl
# pipeline.tf

terraform {
  required_version = ">= 1.5.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

# Artifact bucket
resource "aws_s3_bucket" "artifacts" {
  bucket = "${var.project_name}-pipeline-artifacts-${data.aws_caller_identity.current.account_id}"
  
  tags = var.tags
}

resource "aws_s3_bucket_versioning" "artifacts" {
  bucket = aws_s3_bucket.artifacts.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "artifacts" {
  bucket = aws_s3_bucket.artifacts.id
  
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.pipeline.arn
    }
  }
}

resource "aws_s3_bucket_public_access_block" "artifacts" {
  bucket = aws_s3_bucket.artifacts.id
  
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# KMS key for pipeline encryption
resource "aws_kms_key" "pipeline" {
  description             = "KMS key for pipeline artifacts"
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
        Sid    = "Allow CodePipeline"
        Effect = "Allow"
        Principal = {
          Service = "codepipeline.amazonaws.com"
        }
        Action = [
          "kms:Encrypt",
          "kms:Decrypt",
          "kms:ReEncrypt*",
          "kms:GenerateDataKey*",
          "kms:DescribeKey"
        ]
        Resource = "*"
      },
      {
        Sid    = "Allow CodeBuild"
        Effect = "Allow"
        Principal = {
          Service = "codebuild.amazonaws.com"
        }
        Action = [
          "kms:Encrypt",
          "kms:Decrypt",
          "kms:ReEncrypt*",
          "kms:GenerateDataKey*",
          "kms:DescribeKey"
        ]
        Resource = "*"
      },
      {
        Sid    = "Allow Cross-Account Access"
        Effect = "Allow"
        Principal = {
          AWS = [
            "arn:aws:iam::${var.staging_account_id}:root",
            "arn:aws:iam::${var.production_account_id}:root"
          ]
        }
        Action = [
          "kms:Encrypt",
          "kms:Decrypt",
          "kms:ReEncrypt*",
          "kms:GenerateDataKey*",
          "kms:DescribeKey"
        ]
        Resource = "*"
      }
    ]
  })
}

# CodePipeline
resource "aws_codepipeline" "main" {
  name     = "${var.project_name}-pipeline"
  role_arn = aws_iam_role.codepipeline.arn
  
  artifact_store {
    location = aws_s3_bucket.artifacts.bucket
    type     = "S3"
    
    encryption_key {
      id   = aws_kms_key.pipeline.arn
      type = "KMS"
    }
  }
  
  # Source Stage
  stage {
    name = "Source"
    
    action {
      name             = "Source"
      category         = "Source"
      owner            = "AWS"
      provider         = "CodeStarSourceConnection"
      version          = "1"
      output_artifacts = ["source_output"]
      
      configuration = {
        ConnectionArn    = aws_codestarconnections_connection.github.arn
        FullRepositoryId = var.github_repository
        BranchName       = var.branch_name
      }
    }
  }
  
  # Build Stage
  stage {
    name = "Build"
    
    action {
      name             = "Build"
      category         = "Build"
      owner            = "AWS"
      provider         = "CodeBuild"
      input_artifacts  = ["source_output"]
      output_artifacts = ["build_output"]
      version          = "1"
      
      configuration = {
        ProjectName = aws_codebuild_project.build.name
      }
    }
  }
  
  # Test Stage
  stage {
    name = "Test"
    
    action {
      name             = "UnitTests"
      category         = "Test"
      owner            = "AWS"
      provider         = "CodeBuild"
      input_artifacts  = ["build_output"]
      output_artifacts = ["test_output"]
      version          = "1"
      run_order        = 1
      
      configuration = {
        ProjectName = aws_codebuild_project.test.name
      }
    }
    
    action {
      name             = "IntegrationTests"
      category         = "Test"
      owner            = "AWS"
      provider         = "CodeBuild"
      input_artifacts  = ["build_output"]
      version          = "1"
      run_order        = 2
      
      configuration = {
        ProjectName = aws_codebuild_project.integration_test.name
      }
    }
  }
  
  # Security Scan Stage
  stage {
    name = "SecurityScan"
    
    action {
      name            = "ContainerScan"
      category        = "Invoke"
      owner           = "AWS"
      provider        = "Lambda"
      input_artifacts = ["build_output"]
      version         = "1"
      
      configuration = {
        FunctionName   = aws_lambda_function.security_scan.function_name
        UserParameters = jsonencode({
          ecr_repository = aws_ecr_repository.app.repository_url
        })
      }
    }
  }
  
  # Staging Deployment
  stage {
    name = "DeployStaging"
    
    action {
      name            = "DeployToStaging"
      category        = "Deploy"
      owner           = "AWS"
      provider        = "CodeDeployToECS"
      input_artifacts = ["build_output"]
      version         = "1"
      role_arn        = "arn:aws:iam::${var.staging_account_id}:role/cross-account-deploy"
      
      configuration = {
        ApplicationName                = "${var.project_name}-staging"
        DeploymentGroupName            = "${var.project_name}-staging-dg"
        TaskDefinitionTemplateArtifact = "build_output"
        TaskDefinitionTemplatePath     = "taskdef.json"
        AppSpecTemplateArtifact        = "build_output"
        AppSpecTemplatePath            = "appspec.yaml"
      }
    }
  }
  
  # Manual Approval
  stage {
    name = "Approval"
    
    action {
      name     = "ManualApproval"
      category = "Approval"
      owner    = "AWS"
      provider = "Manual"
      version  = "1"
      
      configuration = {
        NotificationArn = aws_sns_topic.pipeline_approval.arn
        CustomData      = "Please review the staging deployment and approve for production."
      }
    }
  }
  
  # Production Deployment
  stage {
    name = "DeployProduction"
    
    action {
      name            = "DeployToProduction"
      category        = "Deploy"
      owner           = "AWS"
      provider        = "CodeDeployToECS"
      input_artifacts = ["build_output"]
      version         = "1"
      role_arn        = "arn:aws:iam::${var.production_account_id}:role/cross-account-deploy"
      
      configuration = {
        ApplicationName                = "${var.project_name}-production"
        DeploymentGroupName            = "${var.project_name}-production-dg"
        TaskDefinitionTemplateArtifact = "build_output"
        TaskDefinitionTemplatePath     = "taskdef.json"
        AppSpecTemplateArtifact        = "build_output"
        AppSpecTemplatePath            = "appspec-canary.yaml"
      }
    }
  }
  
  tags = var.tags
}
```

### CodeBuild Projects

```hcl
# codebuild.tf

# Build project
resource "aws_codebuild_project" "build" {
  name         = "${var.project_name}-build"
  description  = "Build and push container image"
  service_role = aws_iam_role.codebuild.arn
  
  artifacts {
    type = "CODEPIPELINE"
  }
  
  environment {
    compute_type                = "BUILD_GENERAL1_MEDIUM"
    image                       = "aws/codebuild/amazonlinux2-x86_64-standard:5.0"
    type                        = "LINUX_CONTAINER"
    privileged_mode             = true
    image_pull_credentials_type = "CODEBUILD"
    
    environment_variable {
      name  = "ECR_REPO_URL"
      value = aws_ecr_repository.app.repository_url
    }
    
    environment_variable {
      name  = "AWS_ACCOUNT_ID"
      value = data.aws_caller_identity.current.account_id
    }
  }
  
  source {
    type      = "CODEPIPELINE"
    buildspec = file("${path.module}/buildspecs/build.yaml")
  }
  
  logs_config {
    cloudwatch_logs {
      group_name  = "/codebuild/${var.project_name}"
      stream_name = "build"
    }
  }
  
  vpc_config {
    vpc_id             = var.vpc_id
    subnets            = var.private_subnet_ids
    security_group_ids = [aws_security_group.codebuild.id]
  }
  
  cache {
    type  = "S3"
    location = "${aws_s3_bucket.artifacts.bucket}/cache/build"
  }
  
  tags = var.tags
}

# Test project
resource "aws_codebuild_project" "test" {
  name         = "${var.project_name}-test"
  description  = "Run unit tests"
  service_role = aws_iam_role.codebuild.arn
  
  artifacts {
    type = "CODEPIPELINE"
  }
  
  environment {
    compute_type                = "BUILD_GENERAL1_MEDIUM"
    image                       = "aws/codebuild/amazonlinux2-x86_64-standard:5.0"
    type                        = "LINUX_CONTAINER"
    privileged_mode             = false
    image_pull_credentials_type = "CODEBUILD"
  }
  
  source {
    type      = "CODEPIPELINE"
    buildspec = file("${path.module}/buildspecs/test.yaml")
  }
  
  logs_config {
    cloudwatch_logs {
      group_name  = "/codebuild/${var.project_name}"
      stream_name = "test"
    }
  }
  
  cache {
    type  = "S3"
    location = "${aws_s3_bucket.artifacts.bucket}/cache/test"
  }
  
  tags = var.tags
}

# Integration test project
resource "aws_codebuild_project" "integration_test" {
  name         = "${var.project_name}-integration-test"
  description  = "Run integration tests"
  service_role = aws_iam_role.codebuild.arn
  
  artifacts {
    type = "CODEPIPELINE"
  }
  
  environment {
    compute_type                = "BUILD_GENERAL1_LARGE"
    image                       = "aws/codebuild/amazonlinux2-x86_64-standard:5.0"
    type                        = "LINUX_CONTAINER"
    privileged_mode             = true  # For Docker compose
    image_pull_credentials_type = "CODEBUILD"
  }
  
  source {
    type      = "CODEPIPELINE"
    buildspec = file("${path.module}/buildspecs/integration-test.yaml")
  }
  
  logs_config {
    cloudwatch_logs {
      group_name  = "/codebuild/${var.project_name}"
      stream_name = "integration-test"
    }
  }
  
  vpc_config {
    vpc_id             = var.vpc_id
    subnets            = var.private_subnet_ids
    security_group_ids = [aws_security_group.codebuild.id]
  }
  
  tags = var.tags
}
```

### ECR Repository

```hcl
# ecr.tf

resource "aws_ecr_repository" "app" {
  name                 = var.project_name
  image_tag_mutability = "IMMUTABLE"
  
  image_scanning_configuration {
    scan_on_push = true
  }
  
  encryption_configuration {
    encryption_type = "KMS"
    kms_key         = aws_kms_key.ecr.arn
  }
  
  tags = var.tags
}

resource "aws_ecr_lifecycle_policy" "app" {
  repository = aws_ecr_repository.app.name
  
  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Keep last 30 production images"
        selection = {
          tagStatus     = "tagged"
          tagPrefixList = ["prod-"]
          countType     = "imageCountMoreThan"
          countNumber   = 30
        }
        action = {
          type = "expire"
        }
      },
      {
        rulePriority = 2
        description  = "Keep last 10 staging images"
        selection = {
          tagStatus     = "tagged"
          tagPrefixList = ["staging-"]
          countType     = "imageCountMoreThan"
          countNumber   = 10
        }
        action = {
          type = "expire"
        }
      },
      {
        rulePriority = 3
        description  = "Expire untagged images after 7 days"
        selection = {
          tagStatus   = "untagged"
          countType   = "sinceImagePushed"
          countUnit   = "days"
          countNumber = 7
        }
        action = {
          type = "expire"
        }
      }
    ]
  })
}

# Cross-account access for deployment accounts
resource "aws_ecr_repository_policy" "cross_account" {
  repository = aws_ecr_repository.app.name
  
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "AllowCrossAccountPull"
        Effect = "Allow"
        Principal = {
          AWS = [
            "arn:aws:iam::${var.staging_account_id}:root",
            "arn:aws:iam::${var.production_account_id}:root"
          ]
        }
        Action = [
          "ecr:GetDownloadUrlForLayer",
          "ecr:BatchGetImage",
          "ecr:BatchCheckLayerAvailability"
        ]
      }
    ]
  })
}

resource "aws_kms_key" "ecr" {
  description             = "KMS key for ECR encryption"
  deletion_window_in_days = 7
  enable_key_rotation     = true
  
  tags = var.tags
}
```

### CodeDeploy Configuration

```hcl
# codedeploy.tf (in target accounts)

# CodeDeploy Application
resource "aws_codedeploy_app" "main" {
  compute_platform = "ECS"
  name             = "${var.project_name}-${var.environment}"
}

# Deployment Group with Blue-Green
resource "aws_codedeploy_deployment_group" "main" {
  app_name               = aws_codedeploy_app.main.name
  deployment_group_name  = "${var.project_name}-${var.environment}-dg"
  service_role_arn       = aws_iam_role.codedeploy.arn
  deployment_config_name = var.deployment_config
  
  auto_rollback_configuration {
    enabled = true
    events  = ["DEPLOYMENT_FAILURE", "DEPLOYMENT_STOP_ON_ALARM"]
  }
  
  blue_green_deployment_config {
    deployment_ready_option {
      action_on_timeout = "CONTINUE_DEPLOYMENT"
      wait_time_in_minutes = 5
    }
    
    terminate_blue_instances_on_deployment_success {
      action                           = "TERMINATE"
      termination_wait_time_in_minutes = 60
    }
  }
  
  deployment_style {
    deployment_option = "WITH_TRAFFIC_CONTROL"
    deployment_type   = "BLUE_GREEN"
  }
  
  ecs_service {
    cluster_name = var.ecs_cluster_name
    service_name = var.ecs_service_name
  }
  
  load_balancer_info {
    target_group_pair_info {
      prod_traffic_route {
        listener_arns = [var.alb_listener_arn]
      }
      
      target_group {
        name = var.blue_target_group_name
      }
      
      target_group {
        name = var.green_target_group_name
      }
    }
  }
  
  alarm_configuration {
    enabled = true
    alarms  = var.deployment_alarms
  }
  
  tags = var.tags
}
```

## Buildspec Examples

### build.yaml
```yaml
version: 0.2

phases:
  pre_build:
    commands:
      - echo Logging in to Amazon ECR...
      - aws ecr get-login-password --region $AWS_DEFAULT_REGION | docker login --username AWS --password-stdin $ECR_REPO_URL
      - COMMIT_HASH=$(echo $CODEBUILD_RESOLVED_SOURCE_VERSION | cut -c 1-7)
      - IMAGE_TAG=${COMMIT_HASH:=latest}
  
  build:
    commands:
      - echo Build started on `date`
      - docker build -t $ECR_REPO_URL:$IMAGE_TAG .
      - docker tag $ECR_REPO_URL:$IMAGE_TAG $ECR_REPO_URL:latest
  
  post_build:
    commands:
      - echo Build completed on `date`
      - docker push $ECR_REPO_URL:$IMAGE_TAG
      - docker push $ECR_REPO_URL:latest
      - printf '[{"name":"app","imageUri":"%s"}]' $ECR_REPO_URL:$IMAGE_TAG > imagedefinitions.json

artifacts:
  files:
    - imagedefinitions.json
    - taskdef.json
    - appspec.yaml
    - appspec-canary.yaml
```

## Security Best Practices

- All artifacts encrypted with KMS
- No credentials in buildspecs (use IAM roles)
- Private VPC for CodeBuild (no public IPs)
- Container image scanning enabled
- Immutable image tags
- Cross-account roles with least privilege
- Manual approval gates for production
- Automated rollback on failures

## License

**PROPRIETARY - ALL RIGHTS RESERVED**

See [LICENSE](../LICENSE) for full terms.
