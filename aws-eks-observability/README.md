# AWS EKS Observability Stack

Production-grade observability platform for Amazon EKS clusters featuring Prometheus metrics, Grafana dashboards, Loki log aggregation, Tempo distributed tracing, and AlertManager integration with PagerDuty/Slack.

## Overview

Complete observability solution implementing the three pillars:
- **Metrics**: Prometheus with long-term storage via Thanos/Mimir
- **Logs**: Loki with S3 backend for cost-effective storage
- **Traces**: Tempo with auto-instrumentation
- **Visualization**: Grafana with pre-built dashboards
- **Alerting**: AlertManager with multi-channel notifications

## Architecture

```
                                              ┌─────────────────────────────────────┐
                                              │           Grafana                    │
                                              │    ┌────────────────────────────┐   │
                                              │    │  Dashboards:               │   │
                                              │    │  - Cluster Overview        │   │
                                              │    │  - Node Health             │   │
                                              │    │  - Pod Performance         │   │
                                              │    │  - Application Metrics     │   │
                                              │    │  - Cost Analysis           │   │
                                              │    └────────────────────────────┘   │
                                              └─────────────┬───────────────────────┘
                                                            │
                      ┌─────────────────────────────────────┼─────────────────────────────────────┐
                      │                                     │                                     │
                      ▼                                     ▼                                     ▼
        ┌─────────────────────────┐         ┌─────────────────────────┐         ┌─────────────────────────┐
        │      Prometheus         │         │         Loki            │         │         Tempo           │
        │                         │         │                         │         │                         │
        │  ┌──────────────────┐  │         │  ┌──────────────────┐  │         │  ┌──────────────────┐  │
        │  │ Metrics          │  │         │  │ Log Streams      │  │         │  │ Traces           │  │
        │  │ - kube-state     │  │         │  │ - Application    │  │         │  │ - OpenTelemetry  │  │
        │  │ - node-exporter  │  │         │  │ - System         │  │         │  │ - Jaeger         │  │
        │  │ - cAdvisor       │  │         │  │ - Audit          │  │         │  │ - Zipkin         │  │
        │  │ - Application    │  │         │  │ - Kubernetes     │  │         │  │                  │  │
        │  └──────────────────┘  │         │  └──────────────────┘  │         │  └──────────────────┘  │
        │           │            │         │           │            │         │           │            │
        │           ▼            │         │           ▼            │         │           ▼            │
        │  ┌──────────────────┐  │         │  ┌──────────────────┐  │         │  ┌──────────────────┐  │
        │  │ AlertManager     │  │         │  │ S3 Backend       │  │         │  │ S3 Backend       │  │
        │  │ - PagerDuty      │  │         │  │ (Long-term)      │  │         │  │ (Trace Storage)  │  │
        │  │ - Slack          │  │         │  │                  │  │         │  │                  │  │
        │  │ - Email          │  │         │  │                  │  │         │  │                  │  │
        │  └──────────────────┘  │         │  └──────────────────┘  │         │  └──────────────────┘  │
        └─────────────────────────┘         └─────────────────────────┘         └─────────────────────────┘
                      ▲                                     ▲                                     ▲
                      │                                     │                                     │
                      └─────────────────────────────────────┼─────────────────────────────────────┘
                                                            │
┌───────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                           EKS Cluster                                                      │
│                                                                                                           │
│   ┌─────────────────────────────────────────────────────────────────────────────────────────────────────┐ │
│   │                                     Instrumented Applications                                        │ │
│   │                                                                                                      │ │
│   │   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐       │ │
│   │   │   Pod        │   │   Pod        │   │   Pod        │   │   Pod        │   │   Pod        │       │ │
│   │   │   w/Sidecar  │   │   w/Sidecar  │   │   w/Sidecar  │   │   w/Sidecar  │   │   w/Sidecar  │       │ │
│   │   │   (OTEL)     │   │   (OTEL)     │   │   (OTEL)     │   │   (OTEL)     │   │   (OTEL)     │       │ │
│   │   └──────────────┘   └──────────────┘   └──────────────┘   └──────────────┘   └──────────────┘       │ │
│   └─────────────────────────────────────────────────────────────────────────────────────────────────────┘ │
│                                                                                                           │
│   ┌─────────────────┐   ┌─────────────────┐   ┌─────────────────┐   ┌─────────────────┐                   │
│   │ Node Exporter   │   │ kube-state     │   │ Fluent Bit      │   │ OTEL Collector  │                   │
│   │ (DaemonSet)     │   │ metrics        │   │ (DaemonSet)     │   │ (DaemonSet)     │                   │
│   └─────────────────┘   └─────────────────┘   └─────────────────┘   └─────────────────┘                   │
│                                                                                                           │
└───────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

## Components

### Metrics Stack

| Component | Purpose | Storage |
|-----------|---------|---------|
| **Prometheus** | Metrics collection and short-term storage | EBS (2 weeks) |
| **Thanos Sidecar** | Upload metrics to object storage | S3 (long-term) |
| **Thanos Query** | Federated multi-cluster queries | N/A |
| **Thanos Compactor** | Downsampling and compaction | S3 |
| **kube-state-metrics** | Kubernetes object metrics | N/A |
| **node-exporter** | Node-level metrics | N/A |

### Logging Stack

| Component | Purpose | Storage |
|-----------|---------|---------|
| **Fluent Bit** | Log collection (DaemonSet) | N/A |
| **Loki** | Log aggregation and querying | S3 |
| **Loki Ruler** | Log-based alerting | N/A |

### Tracing Stack

| Component | Purpose | Storage |
|-----------|---------|---------|
| **OTEL Collector** | Trace collection (DaemonSet) | N/A |
| **Tempo** | Trace storage and querying | S3 |
| **Tempo Query** | Trace search | N/A |

## Terraform Implementation

### EKS Addons & IRSA

```hcl
# main.tf

terraform {
  required_version = ">= 1.5.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.23"
    }
    helm = {
      source  = "hashicorp/helm"
      version = "~> 2.11"
    }
  }
}

# Data sources
data "aws_eks_cluster" "cluster" {
  name = var.cluster_name
}

data "aws_eks_cluster_auth" "cluster" {
  name = var.cluster_name
}

# Kubernetes provider
provider "kubernetes" {
  host                   = data.aws_eks_cluster.cluster.endpoint
  cluster_ca_certificate = base64decode(data.aws_eks_cluster.cluster.certificate_authority[0].data)
  token                  = data.aws_eks_cluster_auth.cluster.token
}

# Helm provider
provider "helm" {
  kubernetes {
    host                   = data.aws_eks_cluster.cluster.endpoint
    cluster_ca_certificate = base64decode(data.aws_eks_cluster.cluster.certificate_authority[0].data)
    token                  = data.aws_eks_cluster_auth.cluster.token
  }
}

# Namespace for observability
resource "kubernetes_namespace" "observability" {
  metadata {
    name = "observability"
    labels = {
      "app.kubernetes.io/managed-by" = "terraform"
    }
  }
}
```

### S3 Buckets for Long-Term Storage

```hcl
# storage.tf

# Metrics storage (Thanos/Mimir)
resource "aws_s3_bucket" "metrics" {
  bucket = "${var.project_name}-metrics-${data.aws_caller_identity.current.account_id}"
  
  tags = {
    Purpose = "Prometheus metrics long-term storage"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "metrics" {
  bucket = aws_s3_bucket.metrics.id
  
  rule {
    id     = "transition-to-ia"
    status = "Enabled"
    
    transition {
      days          = 30
      storage_class = "STANDARD_IA"
    }
    
    transition {
      days          = 90
      storage_class = "GLACIER"
    }
    
    expiration {
      days = 365
    }
  }
}

# Logs storage (Loki)
resource "aws_s3_bucket" "logs" {
  bucket = "${var.project_name}-logs-${data.aws_caller_identity.current.account_id}"
  
  tags = {
    Purpose = "Loki logs storage"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "logs" {
  bucket = aws_s3_bucket.logs.id
  
  rule {
    id     = "log-retention"
    status = "Enabled"
    
    transition {
      days          = 14
      storage_class = "STANDARD_IA"
    }
    
    transition {
      days          = 30
      storage_class = "GLACIER"
    }
    
    expiration {
      days = 90
    }
  }
}

# Traces storage (Tempo)
resource "aws_s3_bucket" "traces" {
  bucket = "${var.project_name}-traces-${data.aws_caller_identity.current.account_id}"
  
  tags = {
    Purpose = "Tempo traces storage"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "traces" {
  bucket = aws_s3_bucket.traces.id
  
  rule {
    id     = "trace-retention"
    status = "Enabled"
    
    expiration {
      days = 14  # Traces typically have shorter retention
    }
  }
}

# Block public access for all buckets
resource "aws_s3_bucket_public_access_block" "all" {
  for_each = toset([
    aws_s3_bucket.metrics.id,
    aws_s3_bucket.logs.id,
    aws_s3_bucket.traces.id,
  ])
  
  bucket = each.value
  
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
```

### IRSA for Observability Components

```hcl
# irsa.tf

# IAM role for Prometheus (Thanos)
module "irsa_prometheus" {
  source  = "terraform-aws-modules/iam/aws//modules/iam-role-for-service-accounts-eks"
  version = "~> 5.30"
  
  role_name = "${var.project_name}-prometheus"
  
  oidc_providers = {
    main = {
      provider_arn = var.oidc_provider_arn
      namespace_service_accounts = [
        "observability:prometheus",
        "observability:thanos",
      ]
    }
  }
  
  role_policy_arns = {
    s3 = aws_iam_policy.prometheus_s3.arn
  }
}

resource "aws_iam_policy" "prometheus_s3" {
  name = "${var.project_name}-prometheus-s3"
  
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "s3:GetObject",
          "s3:PutObject",
          "s3:DeleteObject",
          "s3:ListBucket",
        ]
        Resource = [
          aws_s3_bucket.metrics.arn,
          "${aws_s3_bucket.metrics.arn}/*",
        ]
      }
    ]
  })
}

# IAM role for Loki
module "irsa_loki" {
  source  = "terraform-aws-modules/iam/aws//modules/iam-role-for-service-accounts-eks"
  version = "~> 5.30"
  
  role_name = "${var.project_name}-loki"
  
  oidc_providers = {
    main = {
      provider_arn = var.oidc_provider_arn
      namespace_service_accounts = [
        "observability:loki",
      ]
    }
  }
  
  role_policy_arns = {
    s3 = aws_iam_policy.loki_s3.arn
  }
}

resource "aws_iam_policy" "loki_s3" {
  name = "${var.project_name}-loki-s3"
  
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "s3:GetObject",
          "s3:PutObject",
          "s3:DeleteObject",
          "s3:ListBucket",
        ]
        Resource = [
          aws_s3_bucket.logs.arn,
          "${aws_s3_bucket.logs.arn}/*",
        ]
      }
    ]
  })
}

# IAM role for Tempo
module "irsa_tempo" {
  source  = "terraform-aws-modules/iam/aws//modules/iam-role-for-service-accounts-eks"
  version = "~> 5.30"
  
  role_name = "${var.project_name}-tempo"
  
  oidc_providers = {
    main = {
      provider_arn = var.oidc_provider_arn
      namespace_service_accounts = [
        "observability:tempo",
      ]
    }
  }
  
  role_policy_arns = {
    s3 = aws_iam_policy.tempo_s3.arn
  }
}

resource "aws_iam_policy" "tempo_s3" {
  name = "${var.project_name}-tempo-s3"
  
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "s3:GetObject",
          "s3:PutObject",
          "s3:DeleteObject",
          "s3:ListBucket",
        ]
        Resource = [
          aws_s3_bucket.traces.arn,
          "${aws_s3_bucket.traces.arn}/*",
        ]
      }
    ]
  })
}
```

### Helm Releases

```hcl
# helm.tf

# kube-prometheus-stack (Prometheus, Grafana, AlertManager)
resource "helm_release" "prometheus" {
  name       = "prometheus"
  namespace  = kubernetes_namespace.observability.metadata[0].name
  repository = "https://prometheus-community.github.io/helm-charts"
  chart      = "kube-prometheus-stack"
  version    = var.prometheus_chart_version
  
  values = [
    templatefile("${path.module}/values/prometheus.yaml", {
      storage_class     = var.storage_class
      retention_days    = var.prometheus_retention_days
      thanos_bucket     = aws_s3_bucket.metrics.id
      region            = var.aws_region
      irsa_role_arn     = module.irsa_prometheus.iam_role_arn
      alertmanager_config = var.alertmanager_config
    })
  ]
  
  depends_on = [kubernetes_namespace.observability]
}

# Loki for logs
resource "helm_release" "loki" {
  name       = "loki"
  namespace  = kubernetes_namespace.observability.metadata[0].name
  repository = "https://grafana.github.io/helm-charts"
  chart      = "loki"
  version    = var.loki_chart_version
  
  values = [
    templatefile("${path.module}/values/loki.yaml", {
      storage_bucket = aws_s3_bucket.logs.id
      region         = var.aws_region
      irsa_role_arn  = module.irsa_loki.iam_role_arn
    })
  ]
  
  depends_on = [kubernetes_namespace.observability]
}

# Tempo for traces
resource "helm_release" "tempo" {
  name       = "tempo"
  namespace  = kubernetes_namespace.observability.metadata[0].name
  repository = "https://grafana.github.io/helm-charts"
  chart      = "tempo"
  version    = var.tempo_chart_version
  
  values = [
    templatefile("${path.module}/values/tempo.yaml", {
      storage_bucket = aws_s3_bucket.traces.id
      region         = var.aws_region
      irsa_role_arn  = module.irsa_tempo.iam_role_arn
    })
  ]
  
  depends_on = [kubernetes_namespace.observability]
}

# Fluent Bit for log forwarding
resource "helm_release" "fluent_bit" {
  name       = "fluent-bit"
  namespace  = kubernetes_namespace.observability.metadata[0].name
  repository = "https://fluent.github.io/helm-charts"
  chart      = "fluent-bit"
  version    = var.fluent_bit_chart_version
  
  values = [
    file("${path.module}/values/fluent-bit.yaml")
  ]
  
  depends_on = [helm_release.loki]
}

# OpenTelemetry Collector
resource "helm_release" "otel_collector" {
  name       = "otel-collector"
  namespace  = kubernetes_namespace.observability.metadata[0].name
  repository = "https://open-telemetry.github.io/opentelemetry-helm-charts"
  chart      = "opentelemetry-collector"
  version    = var.otel_chart_version
  
  values = [
    file("${path.module}/values/otel-collector.yaml")
  ]
  
  depends_on = [
    helm_release.prometheus,
    helm_release.tempo,
  ]
}
```

## Pre-Built Dashboards

| Dashboard | Description | Data Source |
|-----------|-------------|-------------|
| **Cluster Overview** | Node count, pod count, resource utilization | Prometheus |
| **Node Health** | CPU, memory, disk, network per node | Prometheus |
| **Pod Performance** | Container metrics, restarts, OOMKills | Prometheus |
| **Application RED** | Rate, Errors, Duration per service | Prometheus + Tempo |
| **Cost Analysis** | Resource requests vs usage, waste | Prometheus |
| **SLO Dashboard** | Error budget, availability tracking | Prometheus |
| **Log Explorer** | Log search and visualization | Loki |
| **Trace Explorer** | Distributed trace analysis | Tempo |

## Alerting Rules

```yaml
# Example critical alerts
groups:
  - name: kubernetes-critical
    rules:
      - alert: KubePodCrashLooping
        expr: rate(kube_pod_container_status_restarts_total[15m]) > 0
        for: 1h
        labels:
          severity: critical
        annotations:
          summary: "Pod {{ $labels.pod }} is crash looping"
          
      - alert: KubeNodeNotReady
        expr: kube_node_status_condition{condition="Ready",status="true"} == 0
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "Node {{ $labels.node }} is not ready"
          
      - alert: HighErrorRate
        expr: |
          sum(rate(http_requests_total{status=~"5.."}[5m])) by (service)
          /
          sum(rate(http_requests_total[5m])) by (service) > 0.05
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "Service {{ $labels.service }} has >5% error rate"
```

## Security Best Practices

- **IRSA**: All components use IAM Roles for Service Accounts (no access keys)
- **S3 Encryption**: Server-side encryption enabled on all buckets
- **Network Policies**: Strict pod-to-pod communication rules
- **RBAC**: Minimal permissions for each component
- **No Public Access**: All S3 buckets block public access
- **TLS**: Internal communication encrypted with mTLS

## License

**PROPRIETARY - ALL RIGHTS RESERVED**

See [LICENSE](../LICENSE) for full terms.
