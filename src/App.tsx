/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { Menu, Plus } from 'lucide-react';
import { auth, testConnection } from './lib/firebase';
import {
  ensureWorkspaceProfile,
  seedZaZenRoadmap,
  subscribeApplications,
  subscribeDocuments,
  subscribeReminders,
  toggleReminderDismissed,
  updateApplicationQuickStatus,
} from './services/trackerService';
import type {
  AcceleratorApplication,
  ApplicationStatus,
  DeadlineReminder,
  VaultDocument,
} from './types/tracker';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { Sidebar, type NavTab } from './components/Sidebar';
import { OverviewDashboard } from './components/OverviewDashboard';
import { PipelineBoard } from './components/PipelineBoard';
import { RemindersView } from './components/RemindersView';
import { DocumentVault } from './components/DocumentVault';
import { AgentMcpView } from './components/AgentMcpView';
import { ApplicationDrawer } from './components/ApplicationDrawer';
import { NewApplicationModal } from './components/NewApplicationModal';

const TAB_TITLES: Record<NavTab, string> = {
  overview: 'Action Overview',
  pipeline: 'Pipeline & Deadlines',
  reminders: 'Reminders & Follow-ups',
  vault: 'Document Vault',
  agent: 'AI Agent & MCP Hub',
};

function TrackerWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [applications, setApplications] = useState<AcceleratorApplication[]>([]);
  const [reminders, setReminders] = useState<DeadlineReminder[]>([]);
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) {
      setApplications([]);
      setReminders([]);
      setDocuments([]);
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    let active = true;
    ensureWorkspaceProfile(uid, user?.displayName).catch((err) => {
      console.error('Failed to ensure workspace profile:', err);
    });

    const unsubApps = subscribeApplications(uid, (items) => {
      if (!active) return;
      setApplications(items);
      setDataLoading(false);
    });
    const unsubReminders = subscribeReminders(uid, (items) => {
      if (!active) return;
      setReminders(items);
    });
    const unsubDocs = subscribeDocuments(uid, (items) => {
      if (!active) return;
      setDocuments(items);
    });

    return () => {
      active = false;
      unsubApps();
      unsubReminders();
      unsubDocs();
    };
  }, [authReady, uid, user?.displayName]);

  const selectedApplication = useMemo(
    () => applications.find((a) => a.id === selectedAppId) || null,
    [applications, selectedAppId]
  );

  const urgentReminderCount = useMemo(
    () => reminders.filter((r) => !r.dismissed).length,
    [reminders]
  );

  const handleSeedRoadmap = async () => {
    if (!uid || seeding) return;
    setSeeding(true);
    try {
      await seedZaZenRoadmap(uid);
    } finally {
      setSeeding(false);
    }
  };

  const handleQuickStatusChange = async (
    app: AcceleratorApplication,
    nextStatus: ApplicationStatus
  ) => {
    if (app.status === 'archived') return;
    await updateApplicationQuickStatus(
      app.id,
      nextStatus,
      app.priorityTier,
      app.nextAction
    );
  };

  const handleToggleReminder = async (rem: DeadlineReminder) => {
    await toggleReminderDismissed(rem.id, !rem.dismissed);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <p className="text-sm text-slate-600">Loading workspace...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        counts={{
          applications: applications.length,
          urgentReminders: urgentReminderCount,
          documents: documents.length,
        }}
        userEmail={user.email || ''}
        userName={user.displayName || 'Sriram Narayanamurthy'}
        onSignOut={() => signOut(auth)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-md cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                ZaZen Systems
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-bold text-slate-900 truncate">
                {TAB_TITLES[activeTab]}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Application</span>
          </button>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-[1440px] w-full mx-auto">
          {dataLoading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((idx) => (
                  <div
                    key={idx}
                    className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse"
                  />
                ))}
              </div>
              <div className="h-72 bg-white border border-slate-200 rounded-lg animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewDashboard
                  applications={applications}
                  reminders={reminders}
                  documents={documents}
                  seeding={seeding}
                  onSeedRoadmap={handleSeedRoadmap}
                  onOpenApplication={(app) => setSelectedAppId(app.id)}
                  onToggleReminder={handleToggleReminder}
                  onNavigate={setActiveTab}
                  onOpenNewApplication={() => setShowNewModal(true)}
                />
              )}

              {activeTab === 'pipeline' && (
                <PipelineBoard
                  applications={applications}
                  onSelectApplication={(app) => setSelectedAppId(app.id)}
                  onQuickStatusChange={handleQuickStatusChange}
                  onOpenNewModal={() => setShowNewModal(true)}
                />
              )}

              {activeTab === 'reminders' && (
                <RemindersView
                  uid={user.uid}
                  applications={applications}
                  reminders={reminders}
                  onOpenApplication={(app) => setSelectedAppId(app.id)}
                />
              )}

              {activeTab === 'vault' && (
                <DocumentVault
                  uid={user.uid}
                  applications={applications}
                  documents={documents}
                />
              )}

              {activeTab === 'agent' && (
                <AgentMcpView applications={applications} />
              )}
            </>
          )}
        </main>
      </div>

      {selectedApplication && (
        <ApplicationDrawer
          uid={user.uid}
          application={selectedApplication}
          reminders={reminders}
          documents={documents}
          onClose={() => setSelectedAppId(null)}
          onOpenVaultTab={() => setActiveTab('vault')}
        />
      )}

      {showNewModal && (
        <NewApplicationModal
          uid={user.uid}
          onClose={() => setShowNewModal(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TrackerWorkspace />
    </ErrorBoundary>
  );
}
