# SprintPulse - Enterprise Daily Standup Update Generator

A production-grade web application for generating daily standup updates with Jira Cloud integration, client-side AES-256 encryption, and zero-trust security architecture.

## Key Features

| Feature | Description |
|---------|-------------|
| 🔒 **Privacy-First** | All data stays local, no server-side storage |
| 🛡️ **Zero-Trust Compliant** | Token encrypted client-side with AES-256-GCM |
| 🔐 **Military-Grade Encryption** | PBKDF2 with 310,000 iterations |
| 🔗 **Jira Integration** | Sync assigned issues directly into standups |
| 📱 **PWA Installable** | Works offline, installs as native app |

## Architecture

```
                              SprintPulse Architecture
                              
┌─────────────────────────────────────────────────────────────────────────────┐
│                           BROWSER (Client)                                  │
│                                                                             │
│  ┌────────────────────────────────────────────────────────────────────────┐│
│  │                    SprintPulse Web App (index.html)                    ││
│  │                                                                        ││
│  │  ┌──────────────────────┐    ┌──────────────────────────────────────┐ ││
│  │  │  Update Builder UI   │    │     Jira Integration Module          │ ││
│  │  │  - Yesterday section │    │  - AES-256-GCM token encryption      │ ││
│  │  │  - Today section     │    │  - PBKDF2 310k iterations            │ ││
│  │  │  - Risks/Blockers    │    │  - Session unlock with auto-lock     │ ││
│  │  │  - Copy to clipboard │    │  - Issue sync, sort, import          │ ││
│  │  │  - History/Analytics │    │  - 15 minute idle timeout            │ ││
│  │  └──────────────────────┘    └──────────────────────────────────────┘ ││
│  │                                                                        ││
│  │  ┌──────────────────────────────────────────────────────────────────┐ ││
│  │  │                  Local Storage (Browser)                          │ ││
│  │  │  - Encrypted Jira token (ciphertext only)                        │ ││
│  │  │  - Update history (30 days)                                       │ ││
│  │  │  - User preferences & project configs                             │ ││
│  │  └──────────────────────────────────────────────────────────────────┘ ││
│  └────────────────────────────────────────────────────────────────────────┘│
│                              │ HTTPS (fetch)                               │
└──────────────────────────────│─────────────────────────────────────────────┘
                               │
                               ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                      Node.js Proxy (jira-proxy.js)                           │
│                      Binds to: 127.0.0.1:3001                                │
│                                                                              │
│  - Receives: X-Jira-Domain, X-Jira-Email, X-Jira-Token headers               │
│  - Adds: Authorization: Basic <base64(email:token)>                          │
│  - Forwards to: https://{domain}.atlassian.net                               │
│  - Returns: JSON response with CORS headers                                  │
└──────────────────────────────────────────────────────────────────────────────┘
                               │ HTTPS
                               ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                        Jira Cloud REST API v3                                │
│                 https://{domain}.atlassian.net/rest/api/3/search/jql         │
│                                                                              │
│  - Authenticates with Basic Auth                                             │
│  - Returns assigned issues matching JQL query                                │
│  - Fields: summary, status, issuetype, priority, updated                     │
└──────────────────────────────────────────────────────────────────────────────┘
```

## Security Model

| Security Feature | Implementation |
|-----------------|----------------|
| Token at rest | AES-256-GCM encrypted, never plaintext on disk |
| Token in memory | Decrypted only during active session |
| Idle timeout | 15-minute auto-lock clears token from memory |
| Network access | Proxy on localhost only (127.0.0.1), not network-accessible |
| Data transmission | Zero external transmission except Jira API calls |
| Tracking | Zero cookies, zero analytics, zero telemetry |

## Installation

### Prerequisites

```bash
# Check Node.js (need v14 or higher)
node --version

# Check npm
npm --version
```

### Quick Start

```bash
# Clone the repository
git clone <repo-url>
cd sprint-pulse

# Install http-server globally
npm install -g http-server

# Launch (starts both app server and Jira proxy)
./launch.sh
```

**What launch.sh does:**
- ✅ Starts the app server on `http://localhost:8080`
- ✅ Starts the Jira proxy on `http://127.0.0.1:3001`
- ✅ Opens your browser automatically
- ✅ Ready to use!

> **Note:** Keep the terminal window open while using the app. Press `Ctrl+C` to stop both servers.

## Project Structure

```
sprint-pulse/
├── index.html          # Main app (all-in-one SPA)
├── jira-proxy.js       # Localhost CORS proxy for Jira API
├── launch.sh           # One-command startup script
├── sw.js              # Service worker (offline support)
├── manifest.json      # PWA configuration
└── README.md          # This guide
```

## Jira Integration Setup

### 1. Get Your Jira API Token

1. Go to [Atlassian API Tokens](https://id.atlassian.com/manage-profile/security/api-tokens)
2. Click **"Create API token"**
3. Name it "SprintPulse" and click **Create**
4. Copy the token immediately (you won't see it again!)

### 2. Connect SprintPulse to Jira

In the SprintPulse app:

1. **Open Settings**
   - Scroll to the "Jira Sync" panel
   - Click the ⚙️ gear icon

2. **Fill in Your Details**
   - **Jira Domain**: Your company subdomain (e.g., `mycompany`)
     - If your Jira URL is `https://mycompany.atlassian.net`, enter `mycompany`
   - **Email**: Your Atlassian account email
   - **API Token**: Paste the token you created
   - **Unlock Password**: Create a password to encrypt your token
     - ⚠️ This password encrypts your token locally. Choose something secure!
   - **Project Keys**: Enter your project keys (e.g., `PROJ`)
     - Use project keys, NOT issue numbers (e.g., `PROJ` not `PROJ-123`)
     - Multiple projects? Separate with commas: `PROJ, TEAM, DEV`

3. Click **"Save & Close"**

## Daily Workflow

### Morning Standup Routine

1. **Unlock Your Session**
   - Enter your unlock password in the Jira panel
   - Click "Unlock & Sync"

2. **Select Issues**
   - Your assigned issues appear in the list
   - Check boxes next to issues you worked on

3. **Import to Update**
   - Click "Add to Yesterday" or "Add to Today"
   - Issues automatically formatted and added

4. **Sort & Filter** (optional)
   - **Active First** - in-progress issues at top
   - **Done First** - completed issues at top
   - **Default** - Jira's order (last updated)

5. **Copy & Share**
   - Click "Copy to Clipboard"
   - Paste into Slack, Teams, or email

## Features

### Smart Automation
- ✅ **Auto-formatting** - Items get asterisks automatically
- ✅ **30-day history** - Reload any previous update instantly
- ✅ **Quick actions** - Copy to tomorrow, load templates, export
- ✅ **Keyboard shortcuts** - `Cmd/Ctrl+Enter` to copy, `Enter` to add
- ✅ **Auto-save** - Never lose your work (saves every 5 seconds)

### Enterprise Security
- 🔐 **Military-grade encryption** - AES-256-GCM with 310,000 PBKDF2 iterations
- 🚫 **Zero data tracking** - No cookies, no analytics, no telemetry
- 💾 **Local-only** - All data stays in your browser
- ⏰ **Auto-lock** - 15-minute idle timeout clears credentials
- 🔒 **Localhost proxy** - Not network-accessible

### User Experience
- 🌙 **Dark/Light themes** - Switch based on preference
- 📱 **Responsive design** - Works on desktop, tablet, mobile
- 📲 **PWA installable** - Install as native app, works offline
- 📖 **Interactive tutorial** - Built-in guide for new users
- 📂 **Collapsible panels** - Hide Jira panel when not needed

## Troubleshooting

### "Jira sync returns no issues"

**Possible causes:**
- Check project key is correct (use `PROJ` not `PROJ-123`)
- Verify API token is valid at [Atlassian Security](https://id.atlassian.com/manage-profile/security/api-tokens)
- Make sure proxy is running on `http://127.0.0.1:3001`
- Try unregistering service worker: DevTools → Application → Service Workers → Unregister

### "Token unlock fails"

**Solution:**
- Password must match exactly what you used when saving config
- If you forgot it, clear localStorage and re-enter your token:
  1. Open DevTools (F12)
  2. Go to Application → Local Storage
  3. Delete all SprintPulse entries
  4. Refresh and set up Jira again

### "Proxy won't start"

```bash
# Check if Node.js is installed
node --version

# Kill any stuck processes on port 3001
lsof -ti:3001 | xargs kill -9

# Restart everything
./launch.sh
```

### "App showing old version after updates"

Clear the service worker cache:
1. Open DevTools (F12)
2. Go to Application → Service Workers
3. Click "Unregister"
4. Hard refresh: `Cmd/Ctrl + Shift + R`

## Customization

### Edit `index.html` to personalize:

**Add your project items:**
```javascript
projects: {
  'PROJ-001': 'Your description',
  'PROJ-XXX': 'New item'
}
```

**Change auto-lock timeout:**
```javascript
LOCK_TIMEOUT_MS: 30 * 60 * 1000, // 30 minutes instead of 15
```

**Customize theme colors:**
```css
:root {
  --accent-primary: #3b82f6; /* Change to your brand color */
}
```

## Team Deployment

Each team member needs:
1. The app files (share folder or deploy to internal server)
2. Their own Jira API token (generated individually)
3. Their own unlock password (chosen individually)

## Tips & Best Practices

- 📅 **Start your day with sync** - Unlock Jira first thing
- ⌨️ **Use keyboard shortcuts** - `Cmd/Ctrl+Enter` is faster
- 📚 **Check history** - Don't retype similar updates
- 📝 **Export templates** - Save common update patterns
- 🔐 **Lock when stepping away** - Manual lock is instant
- 📂 **Collapse panels** - Click header to hide when not needed

---

*Built with ❤️ for efficient standups*
