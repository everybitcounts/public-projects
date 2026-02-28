# AWS Cost Optimization Dashboard - Serverless N-Tier Application

A production-grade serverless dashboard for AWS cost optimization with multi-account support, Compute Optimizer integration, and automated recommendations. Estimated monthly cost: **$5-15/month**.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         COST OPTIMIZATION DASHBOARD                         │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   PRESENTATION TIER                                                         │
│   ┌───────────────────────────────────────────────────────────────────────┐ │
│   │                         CloudFront CDN                                │ │
│   │                    (HTTPS, OAC, Edge Caching)                         │ │
│   │                              │                                        │ │
│   │                              ▼                                        │ │
│   │                     S3 Static Website                                 │ │
│   │                  (Next.js Frontend Build)                             │ │
│   └───────────────────────────────────────────────────────────────────────┘ │
│                                  │                                          │
│                                  │ HTTPS                                    │
│                                  ▼                                          │
│   API TIER                                                                  │
│   ┌───────────────────────────────────────────────────────────────────────┐ │
│   │                      API Gateway (REST)                               │ │
│   │                   /api/overview, /api/rightsizing,                    │ │
│   │                   /api/snapshots, /api/costs, etc.                    │ │
│   │                              │                                        │ │
│   │                              ▼                                        │ │
│   │                     Lambda Functions                                  │ │
│   │               ┌─────────────────────────────┐                         │ │
│   │               │    api_handler.py           │                         │ │
│   │               │    data_collector.py        │                         │ │
│   │               │    (Python 3.11)            │                         │ │
│   │               └─────────────────────────────┘                         │ │
│   └───────────────────────────────────────────────────────────────────────┘ │
│                                  │                                          │
│                                  │ STS AssumeRole                          │
│                                  ▼                                          │
│   DATA TIER                                                                 │
│   ┌───────────────────────────────────────────────────────────────────────┐ │
│   │                                                                       │ │
│   │   ┌─────────────────┐     ┌─────────────────────────────────────────┐ │ │
│   │   │    DynamoDB     │     │         AWS Services (Read-Only)        │ │ │
│   │   │  (Metrics Cache)│     │  ┌───────────┐ ┌──────────────────────┐ │ │ │
│   │   │  - 15min TTL    │     │  │ Compute   │ │ Cost Explorer        │ │ │ │
│   │   │  - Pay-per-req  │     │  │ Optimizer │ │ (GetCostAndUsage)    │ │ │ │
│   │   └─────────────────┘     │  └───────────┘ └──────────────────────┘ │ │ │
│   │                           │  ┌───────────┐ ┌──────────────────────┐ │ │ │
│   │                           │  │ EC2       │ │ AWS Backup           │ │ │ │
│   │                           │  │ (describe)│ │ (List vaults/points) │ │ │ │
│   │                           │  └───────────┘ └──────────────────────┘ │ │ │
│   │                           └─────────────────────────────────────────┘ │ │
│   └───────────────────────────────────────────────────────────────────────┘ │
│                                                                             │
│   MULTI-ACCOUNT SUPPORT                                                     │
│   ┌───────────────────────────────────────────────────────────────────────┐ │
│   │  Primary Account         │  Target Accounts (via STS AssumeRole)     │ │
│   │  - Dashboard infra       │  - Account A: CostOptimizationRole        │ │
│   │  - Lambda execution role │  - Account B: CostOptimizationRole        │ │
│   │  - Centralized data      │  - Account N: CostOptimizationRole        │ │
│   └───────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Estimated Monthly Cost

| Service | Estimated Cost |
|---------|---------------|
| CloudFront | $0-1 (free tier) |
| S3 | $0.50 |
| API Gateway | $1-3 |
| Lambda | $1-5 |
| DynamoDB | $1-3 |
| **Total** | **$5-15/month** |

## Project Structure

```
aws-cost-optimizer/
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   ├── components/
│   │   └── lib/
│   ├── next.config.js
│   ├── package.json
│   ├── tailwind.config.js
│   └── tsconfig.json
├── lambda/
│   ├── api_handler.py       # API request handling
│   ├── data_collector.py    # AWS data collection
│   └── requirements.txt
├── terraform/
│   ├── main.tf             # Infrastructure definition
│   ├── variables.tf        # Input variables
│   └── outputs.tf          # Deployment outputs
├── docs/
│   └── SETUP_GUIDE.md
└── README.md
```

## Prerequisites

1. AWS CLI configured with appropriate credentials
2. Terraform >= 1.0
3. Node.js >= 18
4. Python >= 3.11 (for Lambda development)

## Quick Start

### 1. Deploy Infrastructure

```bash
cd terraform

# Initialize Terraform
terraform init

# Create terraform.tfvars
cat > terraform.tfvars << EOF
project_name = "cost-optimization-dashboard"

# Optional: Cross-account roles for multi-account data collection
cross_account_role_arns = [
  "arn:aws:iam::ACCOUNT_ID_1:role/CostOptimizationDashboardRole",
  "arn:aws:iam::ACCOUNT_ID_2:role/CostOptimizationDashboardRole"
]
EOF

# Plan and apply
terraform plan
terraform apply
```

### 2. Build and Deploy Frontend

```bash
cd frontend

# Install dependencies
npm install

# Set API endpoint (from Terraform output)
export NEXT_PUBLIC_API_URL="https://xxxxxxxxxx.execute-api.us-east-1.amazonaws.com"

# Build
npm run build

# Deploy to S3 (use bucket name from Terraform output)
aws s3 sync out/ s3://cost-optimization-dashboard-prod-frontend-ACCOUNT_ID/ --delete

# Invalidate CloudFront cache
aws cloudfront create-invalidation --distribution-id DISTRIBUTION_ID --paths "/*"
```

### 3. Trigger Initial Data Collection

```bash
# Invoke data collector Lambda to populate initial data
aws lambda invoke \
  --function-name cost-optimization-dashboard-prod-data-collector \
  --invocation-type Event \
  response.json
```

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/overview` | GET | Dashboard overview metrics |
| `/api/rightsizing` | GET | Compute Optimizer recommendations |
| `/api/snapshots` | GET | EBS snapshot analysis |
| `/api/scheduling` | GET | Instance scheduling data |
| `/api/costs` | GET | Cost breakdown by type/account |
| `/api/refresh` | POST | Trigger data refresh |

## Cross-Account Setup

To collect data from multiple AWS accounts:

### 1. Deploy Cross-Account Role (in each target account)

```hcl
# In target account
resource "aws_iam_role" "cost_optimization_dashboard" {
  name = "CostOptimizationDashboardRole"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Principal = {
        AWS = "arn:aws:iam::PRIMARY_ACCOUNT_ID:role/cost-optimization-dashboard-prod-lambda-role"
      }
      Action = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "cost_optimization_dashboard" {
  name = "CostOptimizationDashboardPolicy"
  role = aws_iam_role.cost_optimization_dashboard.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = [
        "ec2:DescribeInstances",
        "ec2:DescribeTags",
        "ec2:DescribeSnapshots",
        "ec2:DescribeVolumes",
        "compute-optimizer:GetEC2InstanceRecommendations",
        "compute-optimizer:GetEnrollmentStatus",
        "ce:GetCostAndUsage",
        "backup:ListBackupVaults",
        "backup:ListRecoveryPointsByBackupVault"
      ]
      Resource = "*"
    }]
  })
}
```

### 2. Add Role ARNs to Terraform Variables

```hcl
cross_account_role_arns = [
  "arn:aws:iam::111111111111:role/CostOptimizationDashboardRole",
  "arn:aws:iam::222222222222:role/CostOptimizationDashboardRole"
]
```

## Local Development

### Run Frontend Locally

```bash
cd frontend
npm install
npm run dev
# Open http://localhost:3000
```

### Run API Locally (with SAM)

```bash
cd terraform
sam local start-api
```

## Terraform Cloud Integration

For Terraform Cloud deployment:

```hcl
terraform {
  cloud {
    organization = "your-org"
    workspaces {
      name = "cost-optimization-dashboard"
    }
  }
}
```

## Security Considerations

| Feature | Implementation |
|---------|----------------|
| **IAM Least Privilege** | Lambda roles have read-only access to AWS services |
| **No Secrets in Code** | All sensitive data stored in environment variables |
| **CORS Configuration** | API Gateway configured with appropriate CORS headers |
| **CloudFront OAC** | S3 bucket not publicly accessible, only via CloudFront |
| **DynamoDB Encryption** | Data encrypted at rest by default |

## Monitoring

- **CloudWatch Logs**: All Lambda functions log to CloudWatch
- **API Gateway Access Logs**: Request/response logging enabled
- **CloudWatch Alarms**: Add alarms for Lambda errors, API 5xx responses

## Troubleshooting

### No Data Showing

1. Check Lambda logs in CloudWatch
2. Verify IAM permissions
3. Trigger manual refresh: `POST /api/refresh`

### Cross-Account Access Denied

1. Verify trust relationship in target account role
2. Check Lambda role has `sts:AssumeRole` permission
3. Verify role ARN is correct in environment variables

### Frontend Not Loading

1. Check CloudFront distribution status
2. Verify S3 bucket policy allows CloudFront access
3. Check browser console for CORS errors

## Best Practices

- 📊 **Schedule data collection** - Run collector Lambda every 15 minutes via EventBridge
- 💰 **Set budget alerts** - Configure AWS Budgets alongside this dashboard
- 🔒 **Rotate credentials** - Use IAM roles, not access keys
- 📈 **Enable Compute Optimizer** - Ensure it's enabled in all target accounts
- 🗂️ **Tag resources** - Use consistent tagging for better cost allocation

## License

MIT License - see [LICENSE](LICENSE) for details.

---

*Built for cloud cost optimization at scale*
