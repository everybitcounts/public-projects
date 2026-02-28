import { useState, useEffect } from 'react';
import useSWR from 'swr';
import {
  ChartBarIcon,
  ServerIcon,
  CurrencyDollarIcon,
  CloudIcon,
  ArrowPathIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import { Doughnut, Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement,
} from 'chart.js';

// Register Chart.js components
ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement);

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

const fetcher = (url: string) => fetch(url).then((res) => res.json());

interface OverviewData {
  totalMonthlyCost: number;
  rightsizingOpportunities: number;
  potentialSavings: number;
  snapshotsToReview: number;
  accountsMonitored: number;
  lastUpdated: string;
}

interface RightsizingRecommendation {
  instanceId: string;
  currentType: string;
  recommendedType: string;
  monthlySavings: number;
  accountId: string;
  region: string;
  finding: string;
}

export default function Dashboard() {
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Fetch data with SWR
  const { data: overview, mutate: mutateOverview } = useSWR<OverviewData>(
    `${API_URL}/api/overview`,
    fetcher,
    { refreshInterval: 60000 }
  );

  const { data: rightsizing } = useSWR<{ recommendations: RightsizingRecommendation[] }>(
    `${API_URL}/api/rightsizing`,
    fetcher
  );

  const { data: costs } = useSWR<{ breakdown: any[] }>(
    `${API_URL}/api/costs`,
    fetcher
  );

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await fetch(`${API_URL}/api/refresh`, { method: 'POST' });
      // Wait a moment for data collection to start
      await new Promise((resolve) => setTimeout(resolve, 2000));
      mutateOverview();
    } catch (error) {
      console.error('Refresh failed:', error);
    }
    setIsRefreshing(false);
  };

  // Format currency
  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);

  // Prepare cost chart data
  const costChartData = {
    labels: costs?.breakdown?.slice(0, 5).map((c) => c.service) || [],
    datasets: [
      {
        data: costs?.breakdown?.slice(0, 5).map((c) => c.cost) || [],
        backgroundColor: [
          'rgba(59, 130, 246, 0.8)',
          'rgba(16, 185, 129, 0.8)',
          'rgba(245, 158, 11, 0.8)',
          'rgba(239, 68, 68, 0.8)',
          'rgba(139, 92, 246, 0.8)',
        ],
        borderWidth: 0,
      },
    ],
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <header className="bg-gray-800 border-b border-gray-700">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <CloudIcon className="h-8 w-8 text-blue-500" />
            <h1 className="text-xl font-bold">AWS Cost Optimization Dashboard</h1>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-400">
              Last updated: {overview?.lastUpdated 
                ? new Date(overview.lastUpdated).toLocaleString() 
                : 'Never'}
            </span>
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50"
            >
              <ArrowPathIcon className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {/* Overview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
            <div className="flex items-center justify-between mb-4">
              <span className="text-gray-400">Monthly Cost</span>
              <CurrencyDollarIcon className="h-6 w-6 text-blue-500" />
            </div>
            <p className="text-3xl font-bold">
              {formatCurrency(overview?.totalMonthlyCost || 0)}
            </p>
            <p className="text-sm text-gray-500 mt-2">
              Across {overview?.accountsMonitored || 0} accounts
            </p>
          </div>

          <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
            <div className="flex items-center justify-between mb-4">
              <span className="text-gray-400">Potential Savings</span>
              <ChartBarIcon className="h-6 w-6 text-green-500" />
            </div>
            <p className="text-3xl font-bold text-green-400">
              {formatCurrency(overview?.potentialSavings || 0)}
            </p>
            <p className="text-sm text-gray-500 mt-2">
              Per month with rightsizing
            </p>
          </div>

          <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
            <div className="flex items-center justify-between mb-4">
              <span className="text-gray-400">Rightsizing</span>
              <ServerIcon className="h-6 w-6 text-yellow-500" />
            </div>
            <p className="text-3xl font-bold">
              {overview?.rightsizingOpportunities || 0}
            </p>
            <p className="text-sm text-gray-500 mt-2">
              Instances to review
            </p>
          </div>

          <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
            <div className="flex items-center justify-between mb-4">
              <span className="text-gray-400">Old Snapshots</span>
              <ExclamationTriangleIcon className="h-6 w-6 text-orange-500" />
            </div>
            <p className="text-3xl font-bold">
              {overview?.snapshotsToReview || 0}
            </p>
            <p className="text-sm text-gray-500 mt-2">
              Older than 90 days
            </p>
          </div>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* Cost Breakdown */}
          <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
            <h2 className="text-lg font-semibold mb-4">Cost by Service</h2>
            <div className="h-64 flex items-center justify-center">
              {costs?.breakdown?.length ? (
                <Doughnut 
                  data={costChartData} 
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: {
                        position: 'right',
                        labels: { color: '#9CA3AF' }
                      }
                    }
                  }}
                />
              ) : (
                <p className="text-gray-500">No cost data available</p>
              )}
            </div>
          </div>

          {/* Rightsizing Recommendations */}
          <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
            <h2 className="text-lg font-semibold mb-4">Top Rightsizing Opportunities</h2>
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {rightsizing?.recommendations?.slice(0, 5).map((rec) => (
                <div
                  key={rec.instanceId}
                  className="flex items-center justify-between p-3 bg-gray-700/50 rounded-lg"
                >
                  <div>
                    <p className="font-mono text-sm">{rec.instanceId}</p>
                    <p className="text-xs text-gray-400">
                      {rec.currentType} → {rec.recommendedType}
                    </p>
                  </div>
                  <span className="text-green-400 font-semibold">
                    {formatCurrency(rec.monthlySavings)}/mo
                  </span>
                </div>
              )) || (
                <p className="text-gray-500 text-center py-8">
                  No recommendations available
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="text-center text-gray-500 text-sm">
          <p>Data refreshes every 15 minutes • Estimated monthly costs may vary</p>
        </footer>
      </main>
    </div>
  );
}
