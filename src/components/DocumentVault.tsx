import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  Link2,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DOC_TYPE_LABELS,
  type AcceleratorApplication,
  type StorageMode,
  type VaultDocType,
  type VaultDocument,
} from '../types/tracker';
import {
  createDocumentRecord,
  deleteDocumentRecord,
  makeSafeId,
  updateDocumentDraft,
} from '../services/trackerService';
import {
  deleteLocalBlob,
  getLocalBlob,
  saveLocalBlob,
} from '../lib/localBlobStore';

interface DocumentVaultProps {
  uid: string;
  applications: AcceleratorApplication[];
  documents: VaultDocument[];
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const DocumentVault: React.FC<DocumentVaultProps> = ({
  uid,
  applications,
  documents,
}) => {
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<'all' | VaultDocType>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add document state
  const [addMode, setAddMode] = useState<Exclude<StorageMode, 'bundled_asset'>>('local_file');
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState<VaultDocType>('pitch_deck');
  const [applicationId, setApplicationId] = useState('');
  const [versionLabel, setVersionLabel] = useState('v1');
  const [externalUrl, setExternalUrl] = useState('');
  const [contentDraft, setContentDraft] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [savingNew, setSavingNew] = useState(false);

  // Preview / Draft edit state
  const [draftEditorText, setDraftEditorText] = useState('');
  const [draftVersion, setDraftVersion] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftSavedMsg, setDraftSavedMsg] = useState<string | null>(null);
  const [blobPreviewUrl, setBlobPreviewUrl] = useState<string | null>(null);

  const filteredDocs = useMemo(() => {
    if (typeFilter === 'all') return documents;
    return documents.filter((d) => d.docType === typeFilter);
  }, [documents, typeFilter]);

  const activeDoc = useMemo(() => {
    if (selectedDocId) {
      const found = documents.find((d) => d.id === selectedDocId);
      if (found) return found;
    }
    return filteredDocs[0] || documents[0] || null;
  }, [documents, filteredDocs, selectedDocId]);

  useEffect(() => {
    if (!activeDoc) return;
    setDraftEditorText(activeDoc.contentDraft || '');
    setDraftVersion(activeDoc.versionLabel || 'v1');
    setDraftSavedMsg(null);
  }, [activeDoc?.id, activeDoc?.contentDraft, activeDoc?.versionLabel]);

  useEffect(() => {
    let objectUrl: string | null = null;
    setBlobPreviewUrl(null);
    if (activeDoc?.storageMode === 'local_file' && activeDoc.localBlobKey) {
      getLocalBlob(activeDoc.localBlobKey).then((blob) => {
        if (blob) {
          objectUrl = URL.createObjectURL(blob);
          setBlobPreviewUrl(objectUrl);
        }
      });
    }
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [activeDoc?.id, activeDoc?.storageMode, activeDoc?.localBlobKey]);

  const handleCreateDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || savingNew) return;
    setSavingNew(true);

    try {
      const matchedApp = applications.find((a) => a.id === applicationId);
      const appName = matchedApp ? matchedApp.name : 'Global Vault (Shared Asset)';

      if (addMode === 'local_file') {
        if (!selectedFile) {
          setSavingNew(false);
          return;
        }
        const blobKey = makeSafeId('blob');
        await saveLocalBlob(blobKey, selectedFile);

        let textExtract = '';
        if (
          selectedFile.type.startsWith('text/') ||
          selectedFile.name.endsWith('.md') ||
          selectedFile.name.endsWith('.txt')
        ) {
          textExtract = (await selectedFile.text()).slice(0, 8000);
        }

        const newId = await createDocumentRecord(uid, {
          applicationId,
          applicationName: appName,
          title: docTitle.trim(),
          docType,
          storageMode: 'local_file',
          fileName: selectedFile.name,
          mimeType: selectedFile.type || 'application/octet-stream',
          fileSizeBytes: selectedFile.size,
          externalUrl: '',
          localAssetPath: '',
          localBlobKey: blobKey,
          contentDraft: textExtract,
          versionLabel: versionLabel.trim() || 'v1',
        });
        setSelectedDocId(newId);
      } else if (addMode === 'external_link') {
        const newId = await createDocumentRecord(uid, {
          applicationId,
          applicationName: appName,
          title: docTitle.trim(),
          docType,
          storageMode: 'external_link',
          fileName: '',
          mimeType: 'text/uri-list',
          fileSizeBytes: 0,
          externalUrl: externalUrl.trim(),
          localAssetPath: '',
          localBlobKey: '',
          contentDraft: contentDraft.trim(),
          versionLabel: versionLabel.trim() || 'v1',
        });
        setSelectedDocId(newId);
      } else {
        const newId = await createDocumentRecord(uid, {
          applicationId,
          applicationName: appName,
          title: docTitle.trim(),
          docType,
          storageMode: 'text_draft',
          fileName: `${docTitle.trim().replace(/\s+/g, '_')}.md`,
          mimeType: 'text/markdown',
          fileSizeBytes: new Blob([contentDraft]).size,
          externalUrl: '',
          localAssetPath: '',
          localBlobKey: '',
          contentDraft: contentDraft.trim(),
          versionLabel: versionLabel.trim() || 'Draft 1',
        });
        setSelectedDocId(newId);
      }

      setDocTitle('');
      setExternalUrl('');
      setContentDraft('');
      setSelectedFile(null);
      setShowAddForm(false);
    } finally {
      setSavingNew(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!activeDoc || savingDraft) return;
    setSavingDraft(true);
    setDraftSavedMsg(null);
    try {
      await updateDocumentDraft(activeDoc.id, draftEditorText, draftVersion);
      setDraftSavedMsg('Saved to Firestore.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleDeleteDoc = async (docItem: VaultDocument) => {
    if (docItem.localBlobKey) {
      await deleteLocalBlob(docItem.localBlobKey);
    }
    await deleteDocumentRecord(docItem.id);
    if (selectedDocId === docItem.id) {
      setSelectedDocId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
          {(
            [
              { id: 'all', label: `All Assets (${documents.length})` },
              { id: 'pitch_deck', label: 'Pitch Decks' },
              { id: 'application_qa', label: 'Q&A Drafts' },
              { id: 'financials', label: 'Budgets' },
              { id: 'demo_video', label: 'Demo Videos' },
              { id: 'certificate', label: 'Certificates' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                typeFilter === t.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showAddForm ? 'Close Upload Form' : 'Store Document / Draft'}</span>
        </button>
      </div>

      {/* Add Document Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateDocument}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Add Asset to Document Vault
            </h2>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setAddMode('local_file')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                  addMode === 'local_file'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload File</span>
              </button>
              <button
                type="button"
                onClick={() => setAddMode('text_draft')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                  addMode === 'text_draft'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Q&amp;A / Text Draft</span>
              </button>
              <button
                type="button"
                onClick={() => setAddMode('external_link')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                  addMode === 'external_link'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>External URL</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Document Title *
              </label>
              <input
                type="text"
                required
                maxLength={180}
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="e.g., DPIIT Recognition Certificate or Medic Pilot Video"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Document Type
              </label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as VaultDocType)}
                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                {(Object.keys(DOC_TYPE_LABELS) as VaultDocType[]).map((dt) => (
                  <option key={dt} value={dt}>
                    {DOC_TYPE_LABELS[dt]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Version
              </label>
              <input
                type="text"
                maxLength={40}
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder="v1"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Link to Application
              </label>
              <select
                value={applicationId}
                onChange={(e) => setApplicationId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="">Global Vault (Reusable across all apps)</option>
                {applications.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            {addMode === 'local_file' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Select File (PDF, PNG, Markdown, CSV) *
                </label>
                <input
                  type="file"
                  required
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border file:border-slate-200 file:text-xs file:font-medium file:bg-slate-50 hover:file:bg-slate-100"
                />
              </div>
            )}

            {addMode === 'external_link' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  External URL (DocSend, Drive, Loom, GitHub) *
                </label>
                <input
                  type="url"
                  required
                  maxLength={600}
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
                />
              </div>
            )}
          </div>

          {(addMode === 'text_draft' || addMode === 'external_link') && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {addMode === 'text_draft' ? 'Submission Answers / Markdown Draft' : 'Notes'}
              </label>
              <textarea
                rows={5}
                maxLength={8000}
                value={contentDraft}
                onChange={(e) => setContentDraft(e.target.value)}
                placeholder="Write application answers, key milestones, or talking points..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md leading-relaxed"
              />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingNew}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] disabled:opacity-50 cursor-pointer"
            >
              {savingNew ? 'Saving...' : 'Save to Vault'}
            </button>
          </div>
        </form>
      )}

      {/* Split Vault Browser + Preview / Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          <div className="px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              Stored Assets
            </h3>
          </div>

          {filteredDocs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No documents in this category yet.
            </div>
          ) : (
            filteredDocs.map((docItem) => {
              const isSelected = activeDoc?.id === docItem.id;
              return (
                <button
                  key={docItem.id}
                  type="button"
                  onClick={() => setSelectedDocId(docItem.id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                    isSelected ? 'bg-slate-100/80' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {docItem.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span>{DOC_TYPE_LABELS[docItem.docType]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{docItem.versionLabel}</span>
                      {docItem.fileSizeBytes > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatBytes(docItem.fileSizeBytes)}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 truncate">
                      {docItem.applicationName || 'Global Vault'}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          {!activeDoc ? (
            <div className="py-16 text-center text-xs text-slate-500">
              Select a document on the left to preview or edit.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{DOC_TYPE_LABELS[activeDoc.docType]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeDoc.applicationName || 'Global Vault'}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-1">
                    {activeDoc.title}
                  </h3>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activeDoc.localAssetPath && (
                    <a
                      href={activeDoc.localAssetPath}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open PDF</span>
                    </a>
                  )}
                  {blobPreviewUrl && (
                    <a
                      href={blobPreviewUrl}
                      download={activeDoc.fileName || 'document'}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </a>
                  )}
                  {activeDoc.externalUrl && (
                    <a
                      href={activeDoc.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F4C5C] rounded hover:bg-[#0B3B48]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Link</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteDoc(activeDoc)}
                    className="p-1.5 text-slate-400 hover:text-[#B91C1C] cursor-pointer"
                    aria-label="Delete document"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Embedded PDF Preview for bundled deck or uploaded PDF */}
              {(activeDoc.localAssetPath ||
                (blobPreviewUrl && activeDoc.mimeType === 'application/pdf')) && (
                <div className="border border-slate-200 rounded-md overflow-hidden bg-slate-100">
                  <iframe
                    src={activeDoc.localAssetPath || blobPreviewUrl || ''}
                    title={activeDoc.title}
                    className="w-full h-[480px]"
                  />
                </div>
              )}

              {/* Image preview for uploaded image */}
              {blobPreviewUrl && activeDoc.mimeType.startsWith('image/') && (
                <div className="border border-slate-200 rounded-md overflow-hidden bg-slate-50 p-2">
                  <img
                    src={blobPreviewUrl}
                    alt={activeDoc.title}
                    referrerPolicy="no-referrer"
                    className="max-h-[420px] w-auto mx-auto object-contain"
                  />
                </div>
              )}

              {activeDoc.storageMode === 'local_file' &&
                !blobPreviewUrl &&
                !activeDoc.contentDraft && (
                  <div className="p-4 border border-slate-200 rounded bg-slate-50 text-xs text-slate-600">
                    Local file metadata is synced ({activeDoc.fileName}). Binary file data is stored on the originating browser device.
                  </div>
                )}

              {/* Editable Draft / Summary Notes */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-900">
                    {activeDoc.storageMode === 'text_draft'
                      ? 'Editable Submission Content'
                      : 'Asset Notes & Summary'}
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">Version:</span>
                    <input
                      type="text"
                      maxLength={40}
                      value={draftVersion}
                      onChange={(e) => setDraftVersion(e.target.value)}
                      className="w-24 px-2 py-1 text-xs font-mono border border-slate-200 rounded"
                    />
                  </div>
                </div>

                <textarea
                  rows={activeDoc.localAssetPath ? 4 : 12}
                  maxLength={8000}
                  value={draftEditorText}
                  onChange={(e) => setDraftEditorText(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs font-mono border border-slate-200 rounded-md leading-relaxed text-slate-800 focus:outline-none focus:border-[#0F4C5C]"
                />

                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#15803D] font-medium">
                    {draftSavedMsg || ''}
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    disabled={savingDraft}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingDraft ? 'Saving...' : 'Save Draft'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
