#!/usr/bin/env python3
"""
AWS Instance Scheduling Dashboard Generator
Generates an interactive HTML dashboard for EC2 instance cost optimization.
"""

import boto3
import json
import os
from datetime import datetime, timedelta
from typing import Dict, List, Optional
from dataclasses import dataclass, asdict
import yaml

# ============================================
# Configuration
# ============================================

# Load accounts from config file or environment
def load_accounts_config() -> Dict:
    """Load AWS accounts configuration."""
    config_path = os.path.join(os.path.dirname(__file__), '..', 'config', 'accounts.yaml')
    
    if os.path.exists(config_path):
        with open(config_path, 'r') as f:
            return yaml.safe_load(f)
    
    # Default single account from environment
    return {
        'accounts': [{
            'name': os.getenv('AWS_ACCOUNT_NAME', 'Default'),
            'profile': os.getenv('AWS_PROFILE', 'default'),
            'account_id': os.getenv('AWS_ACCOUNT_ID', '000000000000'),
            'regions': [os.getenv('AWS_REGION', 'us-east-1')]
        }]
    }

# Instance type pricing (hourly rates in USD)
INSTANCE_PRICING = {
    't3.micro': 0.0104,
    't3.small': 0.0208,
    't3.medium': 0.0416,
    't3.large': 0.0832,
    't3.xlarge': 0.1664,
    'm5.large': 0.096,
    'm5.xlarge': 0.192,
    'm5.2xlarge': 0.384,
    'm5.4xlarge': 0.768,
    'c5.large': 0.085,
    'c5.xlarge': 0.17,
    'c5.2xlarge': 0.34,
    'r5.large': 0.126,
    'r5.xlarge': 0.252,
    'r5.2xlarge': 0.504,
}

# Off-hours per month (weekday nights 6PM-8AM = 14hrs * 5 days = 70hrs + weekends 48hrs = 118hrs)
# Conservative estimate: 128 hours
OFF_HOURS_PER_MONTH = 128

# ============================================
# Data Models
# ============================================

@dataclass
class Instance:
    instance_id: str
    name: str
    instance_type: str
    state: str
    account_name: str
    account_id: str
    region: str
    environment: str
    classification: str
    tags: Dict[str, str]
    hourly_cost: float
    monthly_cost: float
    potential_savings: float
    current_schedule: str
    recommended_schedule: str

@dataclass
class AccountSummary:
    name: str
    account_id: str
    total_instances: int
    running_instances: int
    dev_test_instances: int
    production_instances: int
    unknown_instances: int
    total_monthly_cost: float
    potential_savings: float

# ============================================
# AWS Data Collection
# ============================================

class InstanceCollector:
    """Collects EC2 instance data from AWS accounts."""
    
    def __init__(self, accounts_config: Dict):
        self.accounts = accounts_config.get('accounts', [])
    
    def collect_all(self) -> List[Instance]:
        """Collect instances from all configured accounts."""
        all_instances = []
        
        for account in self.accounts:
            try:
                instances = self._collect_account(account)
                all_instances.extend(instances)
            except Exception as e:
                print(f"Error collecting from {account['name']}: {e}")
        
        return all_instances
    
    def _collect_account(self, account: Dict) -> List[Instance]:
        """Collect instances from a single account."""
        instances = []
        
        for region in account.get('regions', ['us-east-1']):
            session = boto3.Session(
                profile_name=account.get('profile'),
                region_name=region
            )
            ec2 = session.client('ec2')
            
            response = ec2.describe_instances()
            
            for reservation in response.get('Reservations', []):
                for instance in reservation.get('Instances', []):
                    instances.append(self._parse_instance(
                        instance, 
                        account['name'],
                        account['account_id'],
                        region
                    ))
        
        return instances
    
    def _parse_instance(self, instance: Dict, account_name: str, 
                        account_id: str, region: str) -> Instance:
        """Parse AWS instance data into Instance model."""
        # Extract tags
        tags = {}
        for tag in instance.get('Tags', []):
            tags[tag['Key']] = tag['Value']
        
        name = tags.get('Name', 'Unnamed')
        environment = self._extract_environment(tags)
        classification = self._classify_instance(environment)
        instance_type = instance.get('InstanceType', 't3.micro')
        
        # Calculate costs
        hourly_cost = INSTANCE_PRICING.get(instance_type, 0.05)
        monthly_cost = hourly_cost * 730  # Approximate hours per month
        potential_savings = hourly_cost * OFF_HOURS_PER_MONTH if classification == 'dev-test' else 0
        
        # Determine schedules
        current_schedule = tags.get('Schedule', 'none')
        recommended_schedule = self._recommend_schedule(classification, current_schedule)
        
        return Instance(
            instance_id=instance.get('InstanceId', ''),
            name=name,
            instance_type=instance_type,
            state=instance.get('State', {}).get('Name', 'unknown'),
            account_name=account_name,
            account_id=account_id,
            region=region,
            environment=environment,
            classification=classification,
            tags=tags,
            hourly_cost=hourly_cost,
            monthly_cost=monthly_cost,
            potential_savings=potential_savings,
            current_schedule=current_schedule,
            recommended_schedule=recommended_schedule
        )
    
    def _extract_environment(self, tags: Dict[str, str]) -> str:
        """Extract environment from tags."""
        env_keys = ['Environment', 'Env', 'environment', 'env', 'Stage', 'stage']
        
        for key in env_keys:
            if key in tags:
                return tags[key].lower()
        
        return 'unknown'
    
    def _classify_instance(self, environment: str) -> str:
        """Classify instance based on environment."""
        dev_test_patterns = ['dev', 'test', 'qa', 'staging', 'sandbox', 'nonprod', 'non-prod']
        prod_patterns = ['prod', 'production', 'prd']
        
        env_lower = environment.lower()
        
        for pattern in dev_test_patterns:
            if pattern in env_lower:
                return 'dev-test'
        
        for pattern in prod_patterns:
            if pattern in env_lower:
                return 'production'
        
        return 'unknown'
    
    def _recommend_schedule(self, classification: str, current_schedule: str) -> str:
        """Recommend a schedule based on classification."""
        if classification != 'dev-test':
            return 'none'
        
        if current_schedule and current_schedule != 'none':
            return current_schedule  # Already scheduled
        
        return 'dev-offhours'  # Default recommendation

# ============================================
# Dashboard Generator
# ============================================

class DashboardGenerator:
    """Generates HTML dashboard from instance data."""
    
    def __init__(self, instances: List[Instance]):
        self.instances = instances
        self.account_summaries = self._generate_account_summaries()
    
    def _generate_account_summaries(self) -> List[AccountSummary]:
        """Generate summary statistics per account."""
        accounts = {}
        
        for instance in self.instances:
            key = instance.account_id
            if key not in accounts:
                accounts[key] = {
                    'name': instance.account_name,
                    'account_id': instance.account_id,
                    'instances': []
                }
            accounts[key]['instances'].append(instance)
        
        summaries = []
        for account_id, data in accounts.items():
            instances = data['instances']
            summaries.append(AccountSummary(
                name=data['name'],
                account_id=data['account_id'],
                total_instances=len(instances),
                running_instances=len([i for i in instances if i.state == 'running']),
                dev_test_instances=len([i for i in instances if i.classification == 'dev-test']),
                production_instances=len([i for i in instances if i.classification == 'production']),
                unknown_instances=len([i for i in instances if i.classification == 'unknown']),
                total_monthly_cost=sum(i.monthly_cost for i in instances if i.state == 'running'),
                potential_savings=sum(i.potential_savings for i in instances)
            ))
        
        return summaries
    
    def generate(self) -> str:
        """Generate complete HTML dashboard."""
        instances_json = json.dumps([asdict(i) for i in self.instances])
        summaries_json = json.dumps([asdict(s) for s in self.account_summaries])
        
        total_instances = len(self.instances)
        total_dev_test = len([i for i in self.instances if i.classification == 'dev-test'])
        total_production = len([i for i in self.instances if i.classification == 'production'])
        total_savings = sum(i.potential_savings for i in self.instances)
        
        return f'''<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>AWS Instance Scheduling Dashboard</title>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <style>
        :root {{
            --bg-primary: #0a0a0a;
            --bg-secondary: #141414;
            --bg-card: #1a1a1a;
            --text-primary: #ffffff;
            --text-secondary: #a0a0a0;
            --accent: #3b82f6;
            --success: #22c55e;
            --warning: #f59e0b;
            --danger: #ef4444;
            --border: #2a2a2a;
        }}
        
        * {{ box-sizing: border-box; margin: 0; padding: 0; }}
        
        body {{
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: var(--bg-primary);
            color: var(--text-primary);
            line-height: 1.6;
        }}
        
        .container {{
            max-width: 1400px;
            margin: 0 auto;
            padding: 20px;
        }}
        
        header {{
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 20px 0;
            border-bottom: 1px solid var(--border);
            margin-bottom: 30px;
        }}
        
        h1 {{ font-size: 24px; font-weight: 600; }}
        
        .header-actions {{
            display: flex;
            gap: 10px;
        }}
        
        .btn {{
            padding: 10px 20px;
            border-radius: 8px;
            border: none;
            cursor: pointer;
            font-size: 14px;
            font-weight: 500;
            transition: all 0.2s;
        }}
        
        .btn-primary {{
            background: var(--accent);
            color: white;
        }}
        
        .btn-secondary {{
            background: var(--bg-card);
            color: var(--text-primary);
            border: 1px solid var(--border);
        }}
        
        .tabs {{
            display: flex;
            gap: 5px;
            margin-bottom: 30px;
            background: var(--bg-secondary);
            padding: 5px;
            border-radius: 10px;
        }}
        
        .tab {{
            padding: 12px 24px;
            border-radius: 8px;
            border: none;
            background: transparent;
            color: var(--text-secondary);
            cursor: pointer;
            font-size: 14px;
            font-weight: 500;
        }}
        
        .tab.active {{
            background: var(--bg-card);
            color: var(--text-primary);
        }}
        
        .tab-content {{
            display: none;
        }}
        
        .tab-content.active {{
            display: block;
        }}
        
        .stats-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
            margin-bottom: 30px;
        }}
        
        .stat-card {{
            background: var(--bg-card);
            padding: 24px;
            border-radius: 12px;
            border: 1px solid var(--border);
        }}
        
        .stat-value {{
            font-size: 32px;
            font-weight: 700;
            margin-bottom: 5px;
        }}
        
        .stat-label {{
            color: var(--text-secondary);
            font-size: 14px;
        }}
        
        .savings {{ color: var(--success); }}
        .dev-test {{ color: var(--warning); }}
        .production {{ color: var(--accent); }}
        
        table {{
            width: 100%;
            border-collapse: collapse;
            background: var(--bg-card);
            border-radius: 12px;
            overflow: hidden;
        }}
        
        th, td {{
            padding: 14px 16px;
            text-align: left;
            border-bottom: 1px solid var(--border);
        }}
        
        th {{
            background: var(--bg-secondary);
            font-weight: 600;
            font-size: 12px;
            text-transform: uppercase;
            color: var(--text-secondary);
        }}
        
        tr:hover {{ background: var(--bg-secondary); }}
        
        .badge {{
            padding: 4px 10px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: 500;
        }}
        
        .badge-dev {{ background: rgba(245, 158, 11, 0.2); color: var(--warning); }}
        .badge-prod {{ background: rgba(59, 130, 246, 0.2); color: var(--accent); }}
        .badge-unknown {{ background: rgba(160, 160, 160, 0.2); color: var(--text-secondary); }}
        .badge-running {{ background: rgba(34, 197, 94, 0.2); color: var(--success); }}
        .badge-stopped {{ background: rgba(239, 68, 68, 0.2); color: var(--danger); }}
        
        .search-box {{
            padding: 12px 16px;
            border-radius: 8px;
            border: 1px solid var(--border);
            background: var(--bg-secondary);
            color: var(--text-primary);
            width: 300px;
            font-size: 14px;
            margin-bottom: 20px;
        }}
        
        .charts-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
            gap: 20px;
            margin-top: 30px;
        }}
        
        .chart-card {{
            background: var(--bg-card);
            padding: 24px;
            border-radius: 12px;
            border: 1px solid var(--border);
        }}
        
        .chart-title {{
            font-size: 16px;
            font-weight: 600;
            margin-bottom: 20px;
        }}
        
        .refresh-time {{
            color: var(--text-secondary);
            font-size: 12px;
        }}
    </style>
</head>
<body>
    <div class="container">
        <header>
            <div>
                <h1>AWS Instance Scheduling Dashboard</h1>
                <span class="refresh-time">Last updated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S UTC')}</span>
            </div>
            <div class="header-actions">
                <button class="btn btn-secondary" onclick="exportCSV()">Export CSV</button>
                <button class="btn btn-primary" onclick="refreshData()">Refresh Data</button>
            </div>
        </header>
        
        <div class="tabs">
            <button class="tab active" onclick="showTab('overview')">Overview</button>
            <button class="tab" onclick="showTab('accounts')">Accounts</button>
            <button class="tab" onclick="showTab('instances')">All Instances</button>
            <button class="tab" onclick="showTab('tasks')">Tasks</button>
        </div>
        
        <!-- Overview Tab -->
        <div id="overview" class="tab-content active">
            <div class="stats-grid">
                <div class="stat-card">
                    <div class="stat-value">{total_instances}</div>
                    <div class="stat-label">Total Instances</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value dev-test">{total_dev_test}</div>
                    <div class="stat-label">Dev/Test Instances</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value production">{total_production}</div>
                    <div class="stat-label">Production Instances</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value savings">${total_savings:.2f}</div>
                    <div class="stat-label">Potential Monthly Savings</div>
                </div>
            </div>
            
            <div class="charts-grid">
                <div class="chart-card">
                    <div class="chart-title">Savings by Account</div>
                    <canvas id="savingsChart"></canvas>
                </div>
                <div class="chart-card">
                    <div class="chart-title">Instance Classification</div>
                    <canvas id="classificationChart"></canvas>
                </div>
            </div>
        </div>
        
        <!-- Accounts Tab -->
        <div id="accounts" class="tab-content">
            <div class="stats-grid" id="accounts-grid"></div>
        </div>
        
        <!-- Instances Tab -->
        <div id="instances" class="tab-content">
            <input type="text" class="search-box" placeholder="Search instances..." 
                   oninput="filterInstances(this.value)">
            <table>
                <thead>
                    <tr>
                        <th>Account</th>
                        <th>Instance ID</th>
                        <th>Name</th>
                        <th>Type</th>
                        <th>State</th>
                        <th>Classification</th>
                        <th>Environment</th>
                        <th>Monthly Cost</th>
                        <th>Est. Savings</th>
                        <th>Recommended</th>
                    </tr>
                </thead>
                <tbody id="instances-table"></tbody>
            </table>
        </div>
        
        <!-- Tasks Tab -->
        <div id="tasks" class="tab-content">
            <div id="tasks-list"></div>
        </div>
    </div>
    
    <script>
        // Data
        const instances = {instances_json};
        const summaries = {summaries_json};
        
        // Tab switching
        function showTab(tabId) {{
            document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
            document.getElementById(tabId).classList.add('active');
            event.target.classList.add('active');
        }}
        
        // Render instances table
        function renderInstancesTable(data) {{
            const tbody = document.getElementById('instances-table');
            tbody.innerHTML = data.map(i => `
                <tr>
                    <td>${{i.account_name}}</td>
                    <td>${{i.instance_id}}</td>
                    <td>${{i.name}}</td>
                    <td>${{i.instance_type}}</td>
                    <td><span class="badge badge-${{i.state === 'running' ? 'running' : 'stopped'}}">${{i.state}}</span></td>
                    <td><span class="badge badge-${{i.classification === 'dev-test' ? 'dev' : i.classification === 'production' ? 'prod' : 'unknown'}}">${{i.classification}}</span></td>
                    <td>${{i.environment}}</td>
                    <td>$${{i.monthly_cost.toFixed(2)}}</td>
                    <td class="savings">$${{i.potential_savings.toFixed(2)}}</td>
                    <td>${{i.recommended_schedule}}</td>
                </tr>
            `).join('');
        }}
        
        // Filter instances
        function filterInstances(query) {{
            const filtered = instances.filter(i => 
                i.name.toLowerCase().includes(query.toLowerCase()) ||
                i.instance_id.toLowerCase().includes(query.toLowerCase()) ||
                i.account_name.toLowerCase().includes(query.toLowerCase())
            );
            renderInstancesTable(filtered);
        }}
        
        // Refresh data
        async function refreshData() {{
            try {{
                const response = await fetch('/api/regenerate-instance-scheduling');
                if (response.ok) {{
                    location.reload();
                }}
            }} catch (e) {{
                console.error('Refresh failed:', e);
            }}
        }}
        
        // Export CSV
        function exportCSV() {{
            const headers = ['Account', 'Instance ID', 'Name', 'Type', 'State', 'Classification', 'Environment', 'Monthly Cost', 'Potential Savings', 'Recommended Schedule'];
            const rows = instances.map(i => [
                i.account_name, i.instance_id, i.name, i.instance_type, i.state,
                i.classification, i.environment, i.monthly_cost.toFixed(2),
                i.potential_savings.toFixed(2), i.recommended_schedule
            ]);
            
            const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\\n');
            const blob = new Blob([csv], {{ type: 'text/csv' }});
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `instance-scheduling-${{new Date().toISOString().split('T')[0]}}.csv`;
            a.click();
        }}
        
        // Charts
        function renderCharts() {{
            // Savings by Account
            new Chart(document.getElementById('savingsChart'), {{
                type: 'bar',
                data: {{
                    labels: summaries.map(s => s.name),
                    datasets: [{{
                        label: 'Potential Savings ($)',
                        data: summaries.map(s => s.potential_savings),
                        backgroundColor: '#22c55e'
                    }}]
                }},
                options: {{
                    responsive: true,
                    plugins: {{ legend: {{ display: false }} }}
                }}
            }});
            
            // Classification breakdown
            const classificationData = {{
                'dev-test': instances.filter(i => i.classification === 'dev-test').length,
                'production': instances.filter(i => i.classification === 'production').length,
                'unknown': instances.filter(i => i.classification === 'unknown').length
            }};
            
            new Chart(document.getElementById('classificationChart'), {{
                type: 'doughnut',
                data: {{
                    labels: ['Dev/Test', 'Production', 'Unknown'],
                    datasets: [{{
                        data: [classificationData['dev-test'], classificationData['production'], classificationData['unknown']],
                        backgroundColor: ['#f59e0b', '#3b82f6', '#6b7280']
                    }}]
                }},
                options: {{ responsive: true }}
            }});
        }}
        
        // Render accounts grid
        function renderAccounts() {{
            const grid = document.getElementById('accounts-grid');
            grid.innerHTML = summaries.map(s => `
                <div class="stat-card">
                    <h3>${{s.name}}</h3>
                    <p style="color: var(--text-secondary); font-size: 12px;">${{s.account_id}}</p>
                    <div style="margin-top: 15px;">
                        <div><strong>${{s.total_instances}}</strong> Total Instances</div>
                        <div class="dev-test"><strong>${{s.dev_test_instances}}</strong> Dev/Test</div>
                        <div class="production"><strong>${{s.production_instances}}</strong> Production</div>
                        <div class="savings" style="margin-top: 10px; font-size: 18px;">
                            <strong>$${{s.potential_savings.toFixed(2)}}</strong> savings/mo
                        </div>
                    </div>
                </div>
            `).join('');
        }}
        
        // Tasks management
        const tasks = [
            {{ id: 1, text: 'Review dev-test instances for scheduling eligibility', done: false }},
            {{ id: 2, text: 'Add Schedule tags to eligible instances', done: false }},
            {{ id: 3, text: 'Deploy Instance Scheduler Lambda function', done: false }},
            {{ id: 4, text: 'Configure EventBridge rules for schedules', done: false }},
            {{ id: 5, text: 'Test start/stop operations in dev environment', done: false }},
            {{ id: 6, text: 'Document scheduling exceptions', done: false }},
            {{ id: 7, text: 'Set up monitoring alerts', done: false }},
            {{ id: 8, text: 'Communicate schedule to development teams', done: false }}
        ];
        
        function loadTasks() {{
            const saved = localStorage.getItem('scheduler_tasks');
            if (saved) {{
                const savedTasks = JSON.parse(saved);
                tasks.forEach(t => {{
                    const savedTask = savedTasks.find(st => st.id === t.id);
                    if (savedTask) t.done = savedTask.done;
                }});
            }}
        }}
        
        function saveTasks() {{
            localStorage.setItem('scheduler_tasks', JSON.stringify(tasks));
        }}
        
        function renderTasks() {{
            const list = document.getElementById('tasks-list');
            list.innerHTML = `
                <div class="stat-card">
                    <h3 style="margin-bottom: 20px;">Implementation Checklist</h3>
                    ${{tasks.map(t => `
                        <div style="display: flex; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--border);">
                            <input type="checkbox" ${{t.done ? 'checked' : ''}} 
                                   onchange="toggleTask(${{t.id}})" 
                                   style="width: 20px; height: 20px; margin-right: 15px;">
                            <span style="${{t.done ? 'text-decoration: line-through; color: var(--text-secondary);' : ''}}">${{t.text}}</span>
                        </div>
                    `).join('')}}
                    <button class="btn btn-secondary" style="margin-top: 20px;" onclick="exportTasks()">Export Tasks</button>
                </div>
            `;
        }}
        
        function toggleTask(id) {{
            const task = tasks.find(t => t.id === id);
            if (task) {{
                task.done = !task.done;
                saveTasks();
                renderTasks();
            }}
        }}
        
        function exportTasks() {{
            const csv = ['Task,Status', ...tasks.map(t => `"${{t.text}}",${{t.done ? 'Complete' : 'Pending'}}`)].join('\\n');
            const blob = new Blob([csv], {{ type: 'text/csv' }});
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'instance-scheduler-tasks.csv';
            a.click();
        }}
        
        // Initialize
        document.addEventListener('DOMContentLoaded', () => {{
            renderInstancesTable(instances);
            renderCharts();
            renderAccounts();
            loadTasks();
            renderTasks();
        }});
    </script>
</body>
</html>'''

# ============================================
# Main Entry Point
# ============================================

def main():
    """Generate the instance scheduling dashboard."""
    print("Loading configuration...")
    config = load_accounts_config()
    
    print(f"Collecting instances from {len(config['accounts'])} accounts...")
    collector = InstanceCollector(config)
    instances = collector.collect_all()
    
    print(f"Found {len(instances)} instances")
    
    print("Generating dashboard...")
    generator = DashboardGenerator(instances)
    html = generator.generate()
    
    # Output path
    output_dir = os.path.join(os.path.dirname(__file__), '..', 'dashboard')
    os.makedirs(output_dir, exist_ok=True)
    output_path = os.path.join(output_dir, 'index.html')
    
    with open(output_path, 'w') as f:
        f.write(html)
    
    print(f"Dashboard generated: {output_path}")
    
    # Summary
    total_savings = sum(i.potential_savings for i in instances)
    dev_test_count = len([i for i in instances if i.classification == 'dev-test'])
    print(f"\nSummary:")
    print(f"  Total Instances: {len(instances)}")
    print(f"  Dev/Test Instances: {dev_test_count}")
    print(f"  Potential Monthly Savings: ${total_savings:.2f}")

if __name__ == '__main__':
    main()
