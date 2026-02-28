/**
 * Homeschool Planner - Core Application
 * Vanilla JavaScript implementation with offline-first architecture
 */

(function() {
  'use strict';

  // ============================================
  // Configuration
  // ============================================
  const CONFIG = {
    SUPABASE_URL: 'YOUR_SUPABASE_URL',
    SUPABASE_ANON_KEY: 'YOUR_SUPABASE_ANON_KEY',
    STORAGE_PREFIX: 'planner_',
    SYNC_INTERVAL: 30000, // 30 seconds
    DAYS: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
  };

  // ============================================
  // Storage Layer (IndexedDB)
  // ============================================
  const Storage = {
    db: null,

    async init() {
      return new Promise((resolve, reject) => {
        const request = indexedDB.open('HomeschoolPlanner', 1);

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          this.db = request.result;
          resolve();
        };

        request.onupgradeneeded = (event) => {
          const db = event.target.result;

          // Students store
          if (!db.objectStoreNames.contains('students')) {
            db.createObjectStore('students', { keyPath: 'id' });
          }

          // Subjects store
          if (!db.objectStoreNames.contains('subjects')) {
            db.createObjectStore('subjects', { keyPath: 'id' });
          }

          // Schedule entries store
          if (!db.objectStoreNames.contains('entries')) {
            const entriesStore = db.createObjectStore('entries', { keyPath: 'id' });
            entriesStore.createIndex('week_start', 'week_start', { unique: false });
            entriesStore.createIndex('student_id', 'student_id', { unique: false });
          }

          // Sync queue store
          if (!db.objectStoreNames.contains('sync_queue')) {
            db.createObjectStore('sync_queue', { keyPath: 'id', autoIncrement: true });
          }

          // Settings store
          if (!db.objectStoreNames.contains('settings')) {
            db.createObjectStore('settings', { keyPath: 'key' });
          }
        };
      });
    },

    async getAll(storeName) {
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.getAll();
        
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    },

    async get(storeName, id) {
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.get(id);
        
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    },

    async put(storeName, data) {
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const request = store.put(data);
        
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    },

    async delete(storeName, id) {
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const request = store.delete(id);
        
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    },

    async getEntriesForWeek(weekStart) {
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction('entries', 'readonly');
        const store = tx.objectStore('entries');
        const index = store.index('week_start');
        const request = index.getAll(weekStart);
        
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
  };

  // ============================================
  // Sync Manager
  // ============================================
  const SyncManager = {
    queue: [],
    isOnline: navigator.onLine,
    supabase: null,

    init(supabaseClient) {
      this.supabase = supabaseClient;
      
      window.addEventListener('online', () => {
        this.isOnline = true;
        this.processQueue();
      });

      window.addEventListener('offline', () => {
        this.isOnline = false;
      });

      // Load pending queue
      this.loadQueue();

      // Start periodic sync
      setInterval(() => this.processQueue(), CONFIG.SYNC_INTERVAL);
    },

    async loadQueue() {
      this.queue = await Storage.getAll('sync_queue');
    },

    async queueChange(operation, table, data) {
      const change = {
        id: Date.now() + '_' + Math.random().toString(36).substr(2, 9),
        operation,
        table,
        data,
        timestamp: Date.now()
      };

      this.queue.push(change);
      await Storage.put('sync_queue', change);

      if (this.isOnline) {
        this.processQueue();
      }
    },

    async processQueue() {
      if (!this.isOnline || !this.supabase || this.queue.length === 0) {
        return;
      }

      const pendingChanges = [...this.queue];
      
      for (const change of pendingChanges) {
        try {
          await this.syncToServer(change);
          
          // Remove from queue on success
          this.queue = this.queue.filter(c => c.id !== change.id);
          await Storage.delete('sync_queue', change.id);
        } catch (error) {
          console.error('Sync failed for change:', change.id, error);
          // Keep in queue for retry
          break;
        }
      }
    },

    async syncToServer(change) {
      const { operation, table, data } = change;

      switch (operation) {
        case 'insert':
          await this.supabase.from(table).insert(data);
          break;
        case 'update':
          await this.supabase.from(table).update(data).eq('id', data.id);
          break;
        case 'delete':
          await this.supabase.from(table).delete().eq('id', data.id);
          break;
      }
    }
  };

  // ============================================
  // Schedule View
  // ============================================
  class ScheduleView {
    constructor(containerId) {
      this.container = document.getElementById(containerId);
      this.weekStart = this.getWeekStart(new Date());
      this.entries = [];
      this.students = [];
      this.subjects = [];
    }

    getWeekStart(date) {
      const d = new Date(date);
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
      d.setDate(diff);
      d.setHours(0, 0, 0, 0);
      return d.toISOString().split('T')[0];
    }

    async loadWeek(weekStart) {
      this.weekStart = weekStart;
      this.entries = await Storage.getEntriesForWeek(weekStart);
      this.students = await Storage.getAll('students');
      this.subjects = await Storage.getAll('subjects');
      this.render();
    }

    render() {
      if (!this.container) return;

      const html = `
        <div class="schedule-header">
          <button class="nav-btn" id="prev-week">←</button>
          <span class="week-label">Week of ${this.formatDate(this.weekStart)}</span>
          <button class="nav-btn" id="next-week">→</button>
        </div>
        
        <div class="schedule-grid">
          ${CONFIG.DAYS.map((day, index) => this.renderDay(day, index)).join('')}
        </div>
      `;

      this.container.innerHTML = html;
      this.bindEvents();
    }

    renderDay(dayName, dayIndex) {
      const dayEntries = this.entries
        .filter(e => e.day_of_week === dayIndex)
        .sort((a, b) => a.sort_order - b.sort_order);

      return `
        <div class="day-column" data-day="${dayIndex}">
          <div class="day-header">${dayName}</div>
          <div class="day-entries">
            ${dayEntries.map(entry => this.renderEntry(entry)).join('')}
          </div>
          <button class="add-entry-btn" data-day="${dayIndex}">+ Add</button>
        </div>
      `;
    }

    renderEntry(entry) {
      const subject = this.subjects.find(s => s.id === entry.subject_id);
      const student = this.students.find(s => s.id === entry.student_id);
      const color = subject?.color || '#6366f1';
      const isCompleted = entry.is_completed;

      return `
        <div class="entry ${isCompleted ? 'completed' : ''}" 
             data-id="${entry.id}"
             style="border-left: 3px solid ${color}">
          <div class="entry-header">
            ${student ? `<span class="student-badge">${student.avatar_emoji}</span>` : ''}
            <span class="subject-name">${subject?.name || 'No Subject'}</span>
          </div>
          <div class="entry-title">${entry.title}</div>
          <div class="entry-actions">
            <button class="complete-btn" data-id="${entry.id}">
              ${isCompleted ? '✓' : '○'}
            </button>
            <button class="edit-btn" data-id="${entry.id}">✎</button>
            <button class="delete-btn" data-id="${entry.id}">×</button>
          </div>
        </div>
      `;
    }

    formatDate(dateStr) {
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-US', { 
        month: 'short', 
        day: 'numeric',
        year: 'numeric'
      });
    }

    bindEvents() {
      // Week navigation
      this.container.querySelector('#prev-week')?.addEventListener('click', () => {
        const prevWeek = new Date(this.weekStart);
        prevWeek.setDate(prevWeek.getDate() - 7);
        this.loadWeek(prevWeek.toISOString().split('T')[0]);
      });

      this.container.querySelector('#next-week')?.addEventListener('click', () => {
        const nextWeek = new Date(this.weekStart);
        nextWeek.setDate(nextWeek.getDate() + 7);
        this.loadWeek(nextWeek.toISOString().split('T')[0]);
      });

      // Complete toggle
      this.container.querySelectorAll('.complete-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const entryId = e.target.dataset.id;
          this.toggleComplete(entryId);
        });
      });

      // Add entry
      this.container.querySelectorAll('.add-entry-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const dayIndex = parseInt(e.target.dataset.day);
          this.showAddEntryModal(dayIndex);
        });
      });

      // Delete entry
      this.container.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const entryId = e.target.dataset.id;
          this.deleteEntry(entryId);
        });
      });
    }

    async toggleComplete(entryId) {
      const entry = this.entries.find(e => e.id === entryId);
      if (!entry) return;

      entry.is_completed = !entry.is_completed;
      entry.completed_at = entry.is_completed ? new Date().toISOString() : null;
      entry.updated_at = new Date().toISOString();

      await Storage.put('entries', entry);
      await SyncManager.queueChange('update', 'schedule_entries', entry);
      
      this.render();
    }

    async addEntry(dayIndex, data) {
      const entry = {
        id: 'entry_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
        family_id: localStorage.getItem('family_id'),
        student_id: data.student_id,
        subject_id: data.subject_id,
        week_start: this.weekStart,
        day_of_week: dayIndex,
        title: data.title,
        description: data.description || '',
        duration_minutes: data.duration || 30,
        is_completed: false,
        completed_at: null,
        sort_order: this.entries.filter(e => e.day_of_week === dayIndex).length,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      await Storage.put('entries', entry);
      await SyncManager.queueChange('insert', 'schedule_entries', entry);
      
      this.entries.push(entry);
      this.render();
    }

    async deleteEntry(entryId) {
      if (!confirm('Delete this entry?')) return;

      const entry = this.entries.find(e => e.id === entryId);
      if (!entry) return;

      await Storage.delete('entries', entryId);
      await SyncManager.queueChange('delete', 'schedule_entries', { id: entryId });
      
      this.entries = this.entries.filter(e => e.id !== entryId);
      this.render();
    }

    showAddEntryModal(dayIndex) {
      // Implementation would show a modal form
      // Simplified version uses prompt
      const title = prompt('Entry title:');
      if (title) {
        this.addEntry(dayIndex, {
          title,
          student_id: this.students[0]?.id,
          subject_id: this.subjects[0]?.id
        });
      }
    }
  }

  // ============================================
  // Authentication
  // ============================================
  const Auth = {
    async verifyPin(pin) {
      const response = await fetch('/api/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin })
      });

      if (!response.ok) {
        throw new Error('Invalid PIN');
      }

      const { family_id, token } = await response.json();
      localStorage.setItem('family_id', family_id);
      localStorage.setItem('auth_token', token);
      
      return { family_id, token };
    },

    async createAccount(name, pin) {
      const response = await fetch('/api/create-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, pin })
      });

      if (!response.ok) {
        throw new Error('Failed to create account');
      }

      return response.json();
    },

    isAuthenticated() {
      return !!localStorage.getItem('auth_token');
    },

    logout() {
      localStorage.removeItem('family_id');
      localStorage.removeItem('auth_token');
    }
  };

  // ============================================
  // Application Entry Point
  // ============================================
  async function initApp() {
    try {
      // Initialize storage
      await Storage.init();
      console.log('[Planner] Storage initialized');

      // Initialize Supabase (if available)
      if (typeof supabase !== 'undefined' && CONFIG.SUPABASE_URL !== 'YOUR_SUPABASE_URL') {
        const supabaseClient = supabase.createClient(
          CONFIG.SUPABASE_URL,
          CONFIG.SUPABASE_ANON_KEY
        );
        SyncManager.init(supabaseClient);
        console.log('[Planner] Sync manager initialized');
      }

      // Check authentication
      if (!Auth.isAuthenticated()) {
        showAuthScreen();
        return;
      }

      // Initialize schedule view
      const scheduleView = new ScheduleView('schedule-container');
      await scheduleView.loadWeek(scheduleView.getWeekStart(new Date()));
      console.log('[Planner] Schedule loaded');

      // Register service worker
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js')
          .then(reg => console.log('[Planner] Service worker registered'))
          .catch(err => console.warn('[Planner] Service worker failed:', err));
      }

    } catch (error) {
      console.error('[Planner] Initialization failed:', error);
    }
  }

  function showAuthScreen() {
    const app = document.getElementById('app');
    if (!app) return;

    app.innerHTML = `
      <div class="auth-screen">
        <h1>Homeschool Planner</h1>
        <div class="auth-form">
          <input type="password" id="pin-input" placeholder="Enter PIN" maxlength="6" />
          <button id="verify-btn">Verify</button>
          <button id="create-btn" class="secondary">Create Account</button>
        </div>
      </div>
    `;

    document.getElementById('verify-btn')?.addEventListener('click', async () => {
      const pin = document.getElementById('pin-input').value;
      try {
        await Auth.verifyPin(pin);
        initApp();
      } catch (error) {
        alert('Invalid PIN');
      }
    });
  }

  // Start application
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }

  // Export for testing
  window.HomeschoolPlanner = {
    Storage,
    SyncManager,
    ScheduleView,
    Auth
  };

})();
