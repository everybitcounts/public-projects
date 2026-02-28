# Homeschool Planner Application

> Modern weekly planner app designed for homeschool families with cloud sync, multi-child support, and curriculum tracking

## Overview

A responsive web application that helps homeschool families organize weekly schedules, track curriculum progress, and manage assignments across multiple children. Features real-time sync, offline support, and family sharing capabilities.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                  Progressive Web App (PWA)                       │
├─────────────────────────────────────────────────────────────────┤
│  Schedule View │ Assignment Tracker │ Curriculum │ Settings     │
└─────────────────────────────────────────────────────────────────┘
                              │
                    ┌─────────┴─────────┐
                    ▼                   ▼
           ┌──────────────┐    ┌──────────────┐
           │  IndexedDB   │    │   Supabase   │
           │  (Offline)   │◄──►│   (Cloud)    │
           └──────────────┘    └──────────────┘
                                      │
                    ┌─────────────────┼─────────────────┐
                    ▼                 ▼                 ▼
           ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
           │  PostgreSQL  │  │   Realtime   │  │    Auth      │
           │  ──────────  │  │   ──────────  │  │   ──────────  │
           │  • Schedules │  │  • Live Sync │  │  • Email     │
           │  • Subjects  │  │  • Changes   │  │  • PIN Auth  │
           │  • Progress  │  │  • Family    │  │  • Device    │
           └──────────────┘  └──────────────┘  └──────────────┘
```

## Features

### 📅 Weekly Schedule Management
- **Drag-and-Drop**: Intuitive schedule building
- **Week Navigation**: Easy week-by-week navigation with date picker
- **Copy Week**: Clone previous week's schedule
- **Multiple Views**: Daily, weekly, and monthly views

### 👨‍👩‍👧‍👦 Multi-Child Support
- **Student Profiles**: Individual profiles per child
- **Color Coding**: Visual distinction between students
- **Shared Subjects**: Family-wide curriculum definitions
- **Independent Progress**: Per-child completion tracking

### 📚 Curriculum Tracking
- **Subject Management**: Create custom subjects
- **Assignment Types**: Lessons, readings, projects, tests
- **Grading**: Optional grade/score tracking
- **Reports**: Weekly/monthly progress summaries

### 🔄 Sync & Offline
- **Real-time Sync**: Changes sync across all devices
- **Offline First**: Full functionality without internet
- **Conflict Resolution**: Smart merge for simultaneous edits
- **Family Sharing**: Share access via PIN codes

### ✏️ Real-Time Collaborative Editing
- **Live Cursors**: See where other family members are editing
- **Instant Updates**: Changes appear across devices in < 100ms
- **Presence Indicators**: See who's currently viewing/editing
- **Edit Locking**: Optional soft locks to prevent overwriting
- **Undo/Redo Sync**: Collaborative undo history
- **Change Attribution**: Track who made each edit

```typescript
// Real-time editing with Supabase Realtime
interface RealtimeSession {
  // Presence tracking
  presence: {
    userId: string;
    deviceId: string;
    displayName: string;
    cursor?: { entryId: string; field: string };
    lastSeen: Date;
  }[];
  
  // Broadcast changes
  broadcast: {
    type: 'entry_updated' | 'entry_created' | 'entry_deleted';
    payload: ScheduleEntry;
    userId: string;
    timestamp: number;
  };
  
  // Conflict resolution strategy
  strategy: 'last_write_wins' | 'manual_merge' | 'auto_merge';
}

// Subscribe to family room for live updates
const channel = supabase.channel(`family:${familyId}`)
  .on('presence', { event: 'sync' }, () => {
    updateActiveMembersList(channel.presenceState());
  })
  .on('broadcast', { event: 'entry_change' }, (payload) => {
    applyRemoteChange(payload);
  })
  .subscribe(async (status) => {
    if (status === 'SUBSCRIBED') {
      await channel.track({
        userId: currentUser.id,
        displayName: currentUser.name,
        deviceId: getDeviceId(),
      });
    }
  });
```

### 📱 Mobile-First Design
- **Responsive UI**: Works on phones, tablets, desktops
- **PWA Support**: Install as native-like app
- **Touch Optimized**: Swipe gestures, large touch targets
- **Dark Mode**: Eye-friendly dark theme

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Vanilla JavaScript, CSS3 |
| Storage | IndexedDB (offline), Supabase (cloud) |
| Auth | PIN-based authentication, Device tokens |
| Hosting | Vercel Edge Network |
| Analytics | Vercel Analytics (privacy-focused) |
| PWA | Service Worker, Web App Manifest |

## Project Structure

```
homeschool-planner-app/
├── index.html               # Main application (single-page)
├── manifest.json            # PWA manifest
├── sw.js                    # Service worker for offline
├── css/
│   ├── main.css            # Core styles
│   ├── components.css      # UI component styles
│   └── themes.css          # Dark/light themes
├── js/
│   ├── app.js              # Application entry point
│   ├── scheduler.js        # Schedule logic
│   ├── storage.js          # IndexedDB wrapper
│   ├── sync.js             # Supabase sync layer
│   ├── auth.js             # Authentication handling
│   └── ui/
│       ├── components.js   # Reusable UI components
│       ├── modals.js       # Dialog handling
│       └── gestures.js     # Touch interactions
├── api/
│   ├── create-account.ts   # Account creation
│   ├── verify-pin.ts       # PIN verification
│   └── sync-data.ts        # Data synchronization
├── lib/
│   └── supabaseClient.js   # Supabase configuration
└── assets/
    ├── icons/              # App icons (various sizes)
    └── images/             # UI assets
```

## Database Schema

```sql
-- Family accounts
CREATE TABLE families (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  pin_hash TEXT NOT NULL,           -- Hashed PIN for auth
  device_tokens TEXT[] DEFAULT '{}', -- Authorized devices
  settings JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Students in family
CREATE TABLE students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID REFERENCES families(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT DEFAULT '#3b82f6',     -- Profile color
  grade_level TEXT,
  avatar_emoji TEXT DEFAULT '📚',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Subjects/courses
CREATE TABLE subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID REFERENCES families(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT DEFAULT '#6366f1',
  icon TEXT DEFAULT '📖',
  curriculum_provider TEXT,         -- e.g., "Saxon Math"
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Weekly schedule entries
CREATE TABLE schedule_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID REFERENCES families(id) ON DELETE CASCADE,
  student_id UUID REFERENCES students(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
  week_start DATE NOT NULL,         -- Monday of the week
  day_of_week INTEGER CHECK (day_of_week BETWEEN 0 AND 6),
  title TEXT NOT NULL,
  description TEXT,
  duration_minutes INTEGER DEFAULT 30,
  is_completed BOOLEAN DEFAULT false,
  completed_at TIMESTAMPTZ,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Sync metadata for conflict resolution
CREATE TABLE sync_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID REFERENCES families(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_id UUID NOT NULL,
  operation TEXT CHECK (operation IN ('insert', 'update', 'delete')),
  data JSONB,
  synced_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE families ENABLE ROW LEVEL SECURITY;
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedule_entries ENABLE ROW LEVEL SECURITY;

-- RLS Policies (simplified)
CREATE POLICY "Users access own family data" ON families
  FOR ALL USING (id = current_setting('app.family_id')::uuid);

CREATE POLICY "Users access own students" ON students
  FOR ALL USING (family_id = current_setting('app.family_id')::uuid);
```

## Key Components

### Schedule View
```javascript
// Simplified schedule rendering
class ScheduleView {
  constructor(containerId, options = {}) {
    this.container = document.getElementById(containerId);
    this.weekStart = this.getWeekStart(new Date());
    this.entries = [];
  }

  async loadWeek(weekStart) {
    this.weekStart = weekStart;
    this.entries = await Storage.getEntriesForWeek(weekStart);
    this.render();
  }

  render() {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    // Render week grid with entries
  }

  async toggleComplete(entryId) {
    const entry = this.entries.find(e => e.id === entryId);
    entry.is_completed = !entry.is_completed;
    await Storage.updateEntry(entry);
    Sync.queueChange('update', 'schedule_entries', entry);
    this.render();
  }
}
```

### Offline Sync
```javascript
// Simplified sync queue
class SyncManager {
  constructor() {
    this.queue = [];
    this.isOnline = navigator.onLine;
    
    window.addEventListener('online', () => this.processQueue());
  }

  queueChange(operation, table, data) {
    this.queue.push({ operation, table, data, timestamp: Date.now() });
    this.saveQueue();
    
    if (this.isOnline) {
      this.processQueue();
    }
  }

  async processQueue() {
    while (this.queue.length > 0) {
      const change = this.queue.shift();
      try {
        await this.syncToServer(change);
      } catch (error) {
        this.queue.unshift(change); // Re-queue on failure
        break;
      }
    }
    this.saveQueue();
  }
}
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/create-account` | Create family account |
| POST | `/api/verify-pin` | Authenticate with PIN |
| POST | `/api/sync-data` | Sync changes to cloud |
| GET | `/api/fetch-data` | Pull latest data |
| POST | `/api/add-device` | Register new device |

## PWA Configuration

### manifest.json
```json
{
  "name": "Homeschool Planner",
  "short_name": "Planner",
  "description": "Weekly planner for homeschool families",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#020617",
  "theme_color": "#38bdf8",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

### Service Worker
- Caches all static assets
- Serves cached content when offline
- Background sync for pending changes
- Push notifications for reminders (optional)

## Deployment

### Environment Variables

```bash
# Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key

# Application Settings
APP_NAME=Homeschool Planner
DEFAULT_THEME=dark
```

### Deploy Commands

```bash
# Install dependencies (minimal)
npm install

# Deploy to Vercel
vercel deploy --prod
```

## Performance

- **Initial Load**: < 1s (cached)
- **Time to Interactive**: < 500ms
- **Lighthouse Score**: 95+ (PWA, Performance)
- **Bundle Size**: < 50KB (gzipped)
- **Offline Support**: Full functionality

## Privacy & Security

- **No Tracking**: Minimal analytics, no third-party trackers
- **PIN Hashed**: bcrypt-hashed PINs stored
- **Local First**: Data stays on device by default
- **Encrypted Sync**: TLS 1.3 for all transfers
- **No Account Required**: Can use fully offline

## Roadmap

- [ ] Calendar integrations (Google, Apple)
- [ ] Curriculum marketplace
- [ ] Assignment sharing between families
- [ ] AI-powered schedule suggestions
- [ ] Print-friendly weekly reports

## License

**PROPRIETARY - ALL RIGHTS RESERVED**

This software and associated documentation files are proprietary and confidential. 
No part of this codebase may be reproduced, distributed, transmitted, displayed, 
published, or broadcast without the prior written permission of the copyright holder.

See [LICENSE](../LICENSE) for full terms.

---

*This is a portfolio demonstration project showcasing full-stack PWA development with offline-first architecture and real-time collaborative editing.*
