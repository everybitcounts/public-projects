// Terraform Academy Platform - Main Application Entry
// React TypeScript implementation for learning management

import React, { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { loadStripe } from '@stripe/stripe-js';

// Configuration
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!);

// Types
interface User {
  id: string;
  email: string;
  full_name: string;
  subscription_tier: 'free' | 'pro' | 'max' | 'enterprise';
  organization_id?: string;
}

interface Course {
  id: string;
  slug: string;
  title: string;
  description: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  estimated_hours: number;
  required_tier: string;
  lessons: Lesson[];
}

interface Lesson {
  id: string;
  title: string;
  type: 'video' | 'reading' | 'lab' | 'quiz';
  duration_minutes: number;
  order: number;
}

interface Progress {
  lesson_id: string;
  completed_at: string | null;
  score?: number;
}

// Custom Hooks
export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        fetchUserProfile(session.user.id);
      } else {
        setLoading(false);
      }
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (session?.user) {
          await fetchUserProfile(session.user.id);
        } else {
          setUser(null);
        }
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  async function fetchUserProfile(userId: string) {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();

    if (data && !error) {
      setUser(data);
    }
    setLoading(false);
  }

  return { user, loading };
}

export function useCourses(tier: string) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchCourses() {
      const tierOrder = { free: 0, pro: 1, max: 2, enterprise: 3 };
      const userTierLevel = tierOrder[tier as keyof typeof tierOrder] ?? 0;

      const { data, error } = await supabase
        .from('courses')
        .select(`
          *,
          lessons (*)
        `)
        .eq('is_published', true)
        .order('created_at', { ascending: false });

      if (data && !error) {
        // Filter courses based on tier
        const accessibleCourses = data.filter(course => {
          const courseTierLevel = tierOrder[course.required_tier as keyof typeof tierOrder] ?? 0;
          return courseTierLevel <= userTierLevel;
        });
        setCourses(accessibleCourses);
      }
      setLoading(false);
    }

    fetchCourses();
  }, [tier]);

  return { courses, loading };
}

export function useProgress(userId: string, courseId: string) {
  const [progress, setProgress] = useState<Progress[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId || !courseId) return;

    async function fetchProgress() {
      const { data, error } = await supabase
        .from('user_progress')
        .select('*')
        .eq('user_id', userId)
        .eq('course_id', courseId);

      if (data && !error) {
        setProgress(data);
      }
      setLoading(false);
    }

    fetchProgress();

    // Subscribe to real-time updates
    const channel = supabase
      .channel(`progress:${userId}:${courseId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'user_progress',
        filter: `user_id=eq.${userId}`
      }, (payload) => {
        fetchProgress();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, courseId]);

  async function markComplete(lessonId: string, score?: number) {
    const { error } = await supabase
      .from('user_progress')
      .upsert({
        user_id: userId,
        course_id: courseId,
        lesson_id: lessonId,
        completed_at: new Date().toISOString(),
        score
      });

    if (!error) {
      setProgress(prev => [
        ...prev.filter(p => p.lesson_id !== lessonId),
        { lesson_id: lessonId, completed_at: new Date().toISOString(), score }
      ]);
    }
  }

  return { progress, loading, markComplete };
}

// Lab Runtime Integration
export class LabRuntime {
  private baseUrl: string;
  private apiKey: string;

  constructor() {
    this.baseUrl = process.env.LAB_RUNTIME_URL!;
    this.apiKey = process.env.LAB_RUNTIME_API_KEY!;
  }

  async provisionEnvironment(labId: string, userId: string): Promise<{
    environmentId: string;
    accessUrl: string;
    credentials: { accessKeyId: string; secretAccessKey: string };
    expiresAt: string;
  }> {
    const response = await fetch(`${this.baseUrl}/environments`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        labId,
        userId,
        ttl: 3600 // 1 hour
      })
    });

    if (!response.ok) {
      throw new Error('Failed to provision lab environment');
    }

    return response.json();
  }

  async validateCompletion(environmentId: string, validationScript: string): Promise<{
    passed: boolean;
    results: Array<{ check: string; passed: boolean; message: string }>;
  }> {
    const response = await fetch(`${this.baseUrl}/environments/${environmentId}/validate`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ script: validationScript })
    });

    return response.json();
  }

  async terminateEnvironment(environmentId: string): Promise<void> {
    await fetch(`${this.baseUrl}/environments/${environmentId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`
      }
    });
  }
}

// Stripe Billing Integration
export async function createCheckoutSession(priceId: string, customerId?: string) {
  const response = await fetch('/api/billing/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ priceId, customerId })
  });

  const { sessionId } = await response.json();
  const stripe = await stripePromise;
  
  if (stripe) {
    await stripe.redirectToCheckout({ sessionId });
  }
}

export async function openBillingPortal(customerId: string) {
  const response = await fetch('/api/billing/portal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customerId })
  });

  const { url } = await response.json();
  window.location.href = url;
}

// Components
export function CourseCard({ course, progress }: { 
  course: Course; 
  progress: Progress[] 
}) {
  const completedLessons = progress.filter(p => p.completed_at).length;
  const totalLessons = course.lessons.length;
  const completionPercent = totalLessons > 0 
    ? Math.round((completedLessons / totalLessons) * 100) 
    : 0;

  return (
    <div className="course-card">
      <div className="course-header">
        <span className={`difficulty-badge ${course.difficulty}`}>
          {course.difficulty}
        </span>
        <span className="duration">{course.estimated_hours}h</span>
      </div>
      <h3>{course.title}</h3>
      <p>{course.description}</p>
      <div className="progress-bar">
        <div 
          className="progress-fill" 
          style={{ width: `${completionPercent}%` }}
        />
      </div>
      <span className="progress-text">
        {completedLessons}/{totalLessons} lessons ({completionPercent}%)
      </span>
    </div>
  );
}

export function LabEnvironment({ 
  lab, 
  onComplete 
}: { 
  lab: { id: string; validationScript: string };
  onComplete: (passed: boolean) => void;
}) {
  const [status, setStatus] = useState<'idle' | 'provisioning' | 'ready' | 'validating'>('idle');
  const [environment, setEnvironment] = useState<any>(null);
  const runtime = new LabRuntime();

  async function startLab() {
    setStatus('provisioning');
    try {
      const env = await runtime.provisionEnvironment(lab.id, 'user-id'); // Replace with actual user ID
      setEnvironment(env);
      setStatus('ready');
    } catch (error) {
      setStatus('idle');
      console.error('Failed to start lab:', error);
    }
  }

  async function validateLab() {
    if (!environment) return;
    
    setStatus('validating');
    const result = await runtime.validateCompletion(
      environment.environmentId,
      lab.validationScript
    );
    setStatus('ready');
    onComplete(result.passed);
  }

  async function endLab() {
    if (environment) {
      await runtime.terminateEnvironment(environment.environmentId);
      setEnvironment(null);
      setStatus('idle');
    }
  }

  return (
    <div className="lab-environment">
      {status === 'idle' && (
        <button onClick={startLab} className="btn-primary">
          Start Lab Environment
        </button>
      )}
      
      {status === 'provisioning' && (
        <div className="loading">
          <span>Provisioning your lab environment...</span>
        </div>
      )}
      
      {status === 'ready' && environment && (
        <div className="lab-active">
          <div className="lab-info">
            <p>Environment ID: {environment.environmentId}</p>
            <p>Expires: {new Date(environment.expiresAt).toLocaleTimeString()}</p>
          </div>
          <iframe 
            src={environment.accessUrl} 
            className="lab-iframe"
            title="Lab Environment"
          />
          <div className="lab-actions">
            <button onClick={validateLab} className="btn-success">
              Validate Completion
            </button>
            <button onClick={endLab} className="btn-danger">
              End Lab
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Export main app
export default function TerraformAcademyApp() {
  const { user, loading: authLoading } = useAuth();
  const { courses, loading: coursesLoading } = useCourses(user?.subscription_tier || 'free');

  if (authLoading || coursesLoading) {
    return <div className="loading">Loading...</div>;
  }

  return (
    <div className="app">
      <header>
        <h1>Terraform Academy</h1>
        {user && (
          <div className="user-info">
            <span>{user.email}</span>
            <span className="tier-badge">{user.subscription_tier}</span>
          </div>
        )}
      </header>
      
      <main>
        <section className="courses-grid">
          {courses.map(course => (
            <CourseCard 
              key={course.id} 
              course={course}
              progress={[]} // Fetch progress for each course
            />
          ))}
        </section>
      </main>
    </div>
  );
}
