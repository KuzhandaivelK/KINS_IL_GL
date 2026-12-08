import React, { useState, useEffect, useMemo } from 'react';
import {
  HeartPulse,
  CheckCircle2,
  AlertTriangle,
  UploadCloud,
  Download,
  Trash2,
  FileText,
  RefreshCw,
  ShieldCheck,
  Save,
  Table2,
  Clock
} from 'lucide-react';
import { proposalService } from '../services/proposalService';
import { MedicalGridRule, ProposalMedicalDocument } from '../types/proposal';

interface ProposalMedicalGridStepProps {
  propNo: string | null;
  age: number;
  sumAssured: number;
  smokerYn: 'Y' | 'N';
  isReadOnly: boolean;
  onSaveDraftFirst?: () => Promise<void>;
}

interface TestUploadDraft {
  file: File | null;
  examDate: string;
  clinicName: string;
  remarks: string;
}

export const ProposalMedicalGridStep: React.FC<ProposalMedicalGridStepProps> = ({
  propNo,
  age,
  sumAssured,
  smokerYn,
  isReadOnly,
  onSaveDraftFirst
}) => {
  const [grid, setGrid] = useState<MedicalGridRule[]>([]);
  const [matchedRule, setMatchedRule] = useState<MedicalGridRule | null>(null);
  const [documents, setDocuments] = useState<ProposalMedicalDocument[]>([]);
  const [loadingGrid, setLoadingGrid] = useState<boolean>(false);
  const [loadingDocs, setLoadingDocs] = useState<boolean>(false);
  const [uploadingTest, setUploadingTest] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Full reference matrix collapsed by default — only required medical tests for matched Age x SA band default on screen
  const [showFullGrid, setShowFullGrid] = useState<boolean>(false);

  // Per-test inline upload draft state keyed by test name
  const [rowDrafts, setRowDrafts] = useState<Record<string, TestUploadDraft>>({});

  const defaultToday = useMemo(() => new Date().toISOString().split('T')[0], []);

  const getRowDraft = (testName: string): TestUploadDraft => {
    return (
      rowDrafts[testName] || {
        file: null,
        examDate: defaultToday,
        clinicName: '',
        remarks: ''
      }
    );
  };

  const updateRowDraft = (testName: string, patch: Partial<TestUploadDraft>) => {
    setRowDrafts((prev) => ({
      ...prev,
      [testName]: {
        ...(prev[testName] || {
          file: null,
          examDate: defaultToday,
          clinicName: '',
          remarks: ''
        }),
        ...patch
      }
    }));
  };

  // Fetch Medical Grid & evaluate rule whenever Age or Sum Assured changes
  useEffect(() => {
    let active = true;
    const loadGrid = async () => {
      setLoadingGrid(true);
      setError(null);
      try {
        const res = await proposalService.getMedicalGrid(age, sumAssured);
        if (!active) return;
        setGrid(res.grid || []);
        setMatchedRule(res.matchedRule || null);
      } catch (err: any) {
        if (!active) return;
        setError(err.message || 'Failed to evaluate medical grid');
      } finally {
        if (active) setLoadingGrid(false);
      }
    };
    loadGrid();
    return () => {
      active = false;
    };
  }, [age, sumAssured]);

  // Fetch uploaded medical documents if proposal is already persisted
  const fetchDocs = async (pNo: string) => {
    setLoadingDocs(true);
    try {
      const res = await proposalService.getMedicalDocuments(pNo);
      setDocuments(res.documents || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load medical documents');
    } finally {
      setLoadingDocs(false);
    }
  };

  useEffect(() => {
    if (propNo) {
      fetchDocs(propNo);
    } else {
      setDocuments([]);
    }
  }, [propNo]);

  // Parse ONLY the required medical tests for the matched Age & Sum Assured band
  const requiredTestsList = useMemo(() => {
    if (!matchedRule || matchedRule.IS_MEDICAL_REQUIRED !== 'Y') return [];
    return matchedRule.REQUIRED_TESTS.split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  }, [matchedRule]);

  // Map uploaded documents by test name (case-insensitive match)
  const docsByTest = useMemo(() => {
    const map: Record<string, ProposalMedicalDocument[]> = {};
    for (const test of requiredTestsList) {
      map[test] = [];
    }
    const unmatched: ProposalMedicalDocument[] = [];

    for (const doc of documents) {
      const matchedTest = requiredTestsList.find(
        (t) => t.toLowerCase() === (doc.TEST_NAME || '').trim().toLowerCase()
      );
      if (matchedTest) {
        map[matchedTest].push(doc);
      } else {
        unmatched.push(doc);
      }
    }
    return { map, unmatched };
  }, [documents, requiredTestsList]);

  const completedTestCount = useMemo(() => {
    return requiredTestsList.filter((t) => (docsByTest.map[t]?.length || 0) > 0).length;
  }, [requiredTestsList, docsByTest]);

  const handleUploadForTest = async (testName: string) => {
    const draft = getRowDraft(testName);
    if (!propNo || !draft.file) return;

    setUploadingTest(testName);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await proposalService.uploadMedicalDocument(propNo, {
        file: draft.file,
        testName,
        examDate: draft.examDate,
        clinicName: draft.clinicName,
        remarks: draft.remarks
      });
      setRowDrafts((prev) => ({
        ...prev,
        [testName]: {
          file: null,
          examDate: defaultToday,
          clinicName: '',
          remarks: ''
        }
      }));
      await fetchDocs(propNo);
      setSuccessMsg(res.message || `Uploaded medical report for ${testName}.`);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setError(err.message || `Failed to upload document for ${testName}`);
    } finally {
      setUploadingTest(null);
    }
  };

  const handleDelete = async (docId: number) => {
    if (!propNo) return;
    setError(null);
    try {
      await proposalService.deleteMedicalDocument(docId);
      await fetchDocs(propNo);
      setSuccessMsg('Medical document removed.');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to delete medical document');
    }
  };

  const isMedicalRequired = matchedRule?.IS_MEDICAL_REQUIRED === 'Y';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl border border-rose-100">
            <HeartPulse className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              Step 5: Medical Grid &amp; Examination Document Upload
            </h2>
            <p className="text-xs text-gray-500">
              Automatically defaults only the required medical tests for the proposal&apos;s Age &times; Sum Assured band, with direct document upload per test.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowFullGrid((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 self-start sm:self-auto"
        >
          <Table2 className="w-3.5 h-3.5 text-blue-600" />
          <span>{showFullGrid ? 'Hide Full Reference Grid' : 'View Full Reference Grid'}</span>
        </button>
      </div>

      {/* Alerts */}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Evaluated Proposal Medical Assessment Card */}
      {loadingGrid ? (
        <div className="p-6 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-center gap-2 text-xs text-gray-600">
          <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
          <span>Evaluating Medical Grid for Age {age} &amp; Sum Assured {Number(sumAssured).toLocaleString('en-US')}...</span>
        </div>
      ) : (
        <div
          className={`p-5 rounded-2xl border-2 space-y-3 ${
            isMedicalRequired
              ? 'bg-amber-50/50 border-amber-200'
              : 'bg-emerald-50/50 border-emerald-200'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-2.5 rounded-xl shrink-0 ${
                  isMedicalRequired
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {isMedicalRequired ? (
                  <AlertTriangle className="w-6 h-6" />
                ) : (
                  <ShieldCheck className="w-6 h-6" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase ${
                      isMedicalRequired
                        ? 'bg-amber-200/80 text-amber-900'
                        : 'bg-emerald-200/80 text-emerald-900'
                    }`}
                  >
                    {isMedicalRequired ? 'Medical Examination Required' : 'No Medical Exam Required (Non-Medical)'}
                  </span>
                  {matchedRule && (
                    <span className="px-2 py-0.5 rounded bg-white/80 border border-gray-200 font-mono text-[11px] font-bold text-gray-700">
                      Code: {matchedRule.MEDICAL_CODE}
                    </span>
                  )}
                  {smokerYn === 'Y' && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold border border-rose-200">
                      Smoker Disclosure Noted
                    </span>
                  )}
                </div>
                <h3 className="text-base font-extrabold text-gray-900 mt-1">
                  {matchedRule ? matchedRule.MEDICAL_CATEGORY : 'Standard Underwriting Assessment'}
                </h3>
                <p className="text-xs text-gray-600 mt-0.5">
                  Life Assured Age: <strong>{age} yrs</strong> &bull; Proposed Sum Assured:{' '}
                  <strong>{Number(sumAssured).toLocaleString('en-US')}</strong>
                  {matchedRule && (
                    <>
                      {' '}
                      &bull; Matched Band:{' '}
                      <strong>
                        Age {matchedRule.AGE_FROM}–{matchedRule.AGE_TO}
                      </strong>{' '}
                      /{' '}
                      <strong>
                        SA {Number(matchedRule.SA_FROM).toLocaleString('en-US')} –{' '}
                        {Number(matchedRule.SA_TO) >= 999999999
                          ? 'Above'
                          : Number(matchedRule.SA_TO).toLocaleString('en-US')}
                      </strong>
                    </>
                  )}
                </p>
              </div>
            </div>

            {isMedicalRequired && (
              <div className="text-left md:text-right shrink-0">
                <div className="text-[11px] font-bold text-gray-500 uppercase">Tests Completed</div>
                <div className="text-2xl font-black text-gray-900">
                  {completedTestCount} <span className="text-sm font-semibold text-gray-500">/ {requiredTestsList.length}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Optional Full Reference Medical Grid Matrix (Collapsed by Default) */}
      {showFullGrid && grid.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-2xs">
          <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-gray-800 uppercase tracking-wider">
              Full Reference Medical Grid (Age Band &times; Sum Assured Band)
            </h3>
            <span className="text-[11px] text-gray-500">Matched band highlighted</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50/70 border-b border-gray-200 text-gray-500 font-bold uppercase">
                <tr>
                  <th className="py-2.5 px-3">Age Band</th>
                  <th className="py-2.5 px-3">Sum Assured Band</th>
                  <th className="py-2.5 px-3 text-center">Code</th>
                  <th className="py-2.5 px-3">Medical Category</th>
                  <th className="py-2.5 px-3">Required Tests / Examinations</th>
                  <th className="py-2.5 px-3 text-center">Medical Required?</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {grid.map((r) => {
                  const isMatch = matchedRule?.GRID_ID === r.GRID_ID;
                  return (
                    <tr
                      key={r.GRID_ID}
                      className={
                        isMatch
                          ? r.IS_MEDICAL_REQUIRED === 'N'
                            ? 'bg-emerald-50 font-semibold ring-1 ring-inset ring-emerald-300'
                            : 'bg-amber-50 font-semibold ring-1 ring-inset ring-amber-300'
                          : 'hover:bg-gray-50/70'
                      }
                    >
                      <td className="py-2 px-3 whitespace-nowrap font-bold text-gray-900">
                        {r.AGE_FROM} – {r.AGE_TO} yrs
                        {isMatch && (
                          <span className="ml-2 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-blue-600 text-white uppercase">
                            Matched
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-mono text-gray-700">
                        {Number(r.SA_FROM).toLocaleString('en-US')} –{' '}
                        {Number(r.SA_TO) >= 999999999
                          ? 'Above'
                          : Number(r.SA_TO).toLocaleString('en-US')}
                      </td>
                      <td className="py-2 px-3 text-center font-mono font-bold text-blue-700">
                        {r.MEDICAL_CODE}
                      </td>
                      <td className="py-2 px-3 text-gray-800">{r.MEDICAL_CATEGORY}</td>
                      <td className="py-2 px-3 text-gray-600">{r.REQUIRED_TESTS}</td>
                      <td className="py-2 px-3 text-center whitespace-nowrap">
                        {r.IS_MEDICAL_REQUIRED === 'N' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            No Medical Exam
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            Required
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* REQUIRED MEDICAL TESTS GRID WITH PER-TEST DOCUMENT UPLOAD             */}
      {/* ===================================================================== */}
      {isMedicalRequired && requiredTestsList.length > 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-2xs">
          <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <UploadCloud className="w-4 h-4 text-blue-600" />
                <span>Required Medical Tests &amp; Document Upload</span>
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Upload the examination report directly against each required test for Age {matchedRule?.AGE_FROM}–{matchedRule?.AGE_TO} / SA {Number(matchedRule?.SA_FROM || 0).toLocaleString('en-US')}–{Number(matchedRule?.SA_TO || 0) >= 999999999 ? 'Above' : Number(matchedRule?.SA_TO || 0).toLocaleString('en-US')}.
              </p>
            </div>
            {propNo && (
              <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-mono text-xs font-bold border border-blue-100 self-start sm:self-auto">
                Proposal: {propNo}
              </span>
            )}
          </div>

          {!propNo ? (
            <div className="p-6 text-center space-y-3 bg-blue-50/40">
              <FileText className="w-8 h-8 text-blue-500 mx-auto" />
              <div>
                <p className="text-sm font-bold text-gray-900">
                  {requiredTestsList.length} Medical Test(s) Required — Save Proposal Draft to Upload Reports
                </p>
                <p className="text-xs text-gray-600 mt-1">
                  Required tests: <strong>{requiredTestsList.join(', ')}</strong>
                </p>
              </div>
              {onSaveDraftFirst && !isReadOnly && (
                <button
                  type="button"
                  onClick={onSaveDraftFirst}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Draft Now &amp; Enable Document Upload</span>
                </button>
              )}
            </div>
          ) : loadingDocs ? (
            <div className="p-8 text-center text-xs text-gray-500">
              <RefreshCw className="w-4 h-4 animate-spin inline mr-1.5 text-blue-600" />
              Loading medical test documents...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50/80 border-b border-gray-200 text-gray-500 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-3 w-10 text-center">#</th>
                    <th className="py-3 px-3">Required Medical Test</th>
                    <th className="py-3 px-3 text-center w-28">Status</th>
                    <th className="py-3 px-3">Uploaded Report(s)</th>
                    {!isReadOnly && <th className="py-3 px-3">Upload Report Against Test</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {requiredTestsList.map((testName, idx) => {
                    const testDocs = docsByTest.map[testName] || [];
                    const isUploaded = testDocs.length > 0;
                    const draft = getRowDraft(testName);
                    const isRowUploading = uploadingTest === testName;

                    return (
                      <tr
                        key={testName}
                        className={isUploaded ? 'bg-emerald-50/25 hover:bg-emerald-50/40' : 'hover:bg-gray-50/60'}
                      >
                        <td className="py-3 px-3 text-center font-mono font-bold text-gray-400 align-top">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-3 align-top">
                          <div className="flex items-start gap-2">
                            <HeartPulse className={`w-4 h-4 shrink-0 mt-0.5 ${isUploaded ? 'text-emerald-600' : 'text-rose-500'}`} />
                            <div>
                              <div className="font-bold text-gray-900">{testName}</div>
                              <div className="text-[10px] text-gray-400 mt-0.5">Mandatory for matched band</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center align-top">
                          {isUploaded ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Uploaded</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              <Clock className="w-3 h-3" />
                              <span>Pending</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top min-w-[220px]">
                          {testDocs.length === 0 ? (
                            <span className="text-[11px] text-gray-400 italic">No file uploaded yet</span>
                          ) : (
                            <div className="space-y-1.5">
                              {testDocs.map((doc) => (
                                <div
                                  key={doc.MED_DOC_ID}
                                  className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white border border-gray-200 shadow-2xs"
                                >
                                  <div className="min-w-0">
                                    <div className="font-semibold text-blue-700 truncate max-w-[180px]" title={doc.FILE_NAME}>
                                      {doc.FILE_NAME}
                                    </div>
                                    <div className="text-[10px] text-gray-400 truncate">
                                      {(doc.FILE_SIZE / 1024).toFixed(1)} KB
                                      {doc.EXAM_DATE ? ` • ${doc.EXAM_DATE}` : ''}
                                      {doc.CLINIC_NAME ? ` • ${doc.CLINIC_NAME}` : ''}
                                    </div>
                                  </div>
                                  <div className="inline-flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => proposalService.downloadMedicalDocument(doc.MED_DOC_ID, doc.FILE_NAME)}
                                      title="Download report"
                                      className="p-1.5 rounded-md border border-gray-200 text-gray-700 hover:bg-gray-100"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </button>
                                    {!isReadOnly && (
                                      <button
                                        type="button"
                                        onClick={() => handleDelete(doc.MED_DOC_ID)}
                                        title="Remove report"
                                        className="p-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>

                        {!isReadOnly && (
                          <td className="py-3 px-3 align-top min-w-[340px]">
                            <div className="space-y-2 p-2.5 rounded-lg bg-gray-50/90 border border-gray-200">
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="date"
                                  value={draft.examDate}
                                  onChange={(e) => updateRowDraft(testName, { examDate: e.target.value })}
                                  title="Examination Date"
                                  className="text-[11px] rounded-md border border-gray-300 px-2 py-1 bg-white"
                                />
                                <input
                                  type="text"
                                  value={draft.clinicName}
                                  onChange={(e) => updateRowDraft(testName, { clinicName: e.target.value })}
                                  placeholder="Clinic / Lab name"
                                  className="text-[11px] rounded-md border border-gray-300 px-2 py-1 bg-white"
                                />
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  type="file"
                                  accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                                  onChange={(e) => updateRowDraft(testName, { file: e.target.files?.[0] || null })}
                                  className="flex-1 min-w-0 text-[11px] text-gray-600 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-[11px] file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleUploadForTest(testName)}
                                  disabled={!draft.file || isRowUploading}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-600 text-white text-[11px] font-bold hover:bg-blue-700 disabled:opacity-40 shrink-0"
                                >
                                  <UploadCloud className="w-3.5 h-3.5" />
                                  <span>{isRowUploading ? 'Uploading...' : 'Upload'}</span>
                                </button>
                              </div>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        !loadingGrid && (
          <div className="p-6 rounded-xl bg-emerald-50/40 border border-emerald-200 text-center space-y-1">
            <ShieldCheck className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="text-sm font-bold text-emerald-900">No Medical Tests Required for This Age &amp; Sum Assured Band</p>
            <p className="text-xs text-emerald-700">
              Non-Medical health declaration is sufficient. You may proceed directly to the next step.
            </p>
          </div>
        )
      )}

      {/* Additional / Previously Uploaded Documents (if any exist outside current band's tests) */}
      {docsByTest.unmatched.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-2 shadow-2xs">
          <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
            Additional Uploaded Medical Documents ({docsByTest.unmatched.length})
          </h4>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 font-bold uppercase">
                <tr>
                  <th className="py-2 px-3">Test Name</th>
                  <th className="py-2 px-3">File Name</th>
                  <th className="py-2 px-3">Clinic / Exam Date</th>
                  <th className="py-2 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {docsByTest.unmatched.map((doc) => (
                  <tr key={doc.MED_DOC_ID}>
                    <td className="py-2 px-3 font-bold text-gray-800">{doc.TEST_NAME}</td>
                    <td className="py-2 px-3 text-blue-700 font-medium">{doc.FILE_NAME}</td>
                    <td className="py-2 px-3 text-gray-600">
                      {doc.CLINIC_NAME || '—'} {doc.EXAM_DATE ? `(${doc.EXAM_DATE})` : ''}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => proposalService.downloadMedicalDocument(doc.MED_DOC_ID, doc.FILE_NAME)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-gray-200 text-gray-700 hover:bg-gray-100 text-[11px] font-semibold"
                        >
                          <Download className="w-3 h-3" />
                          <span>Download</span>
                        </button>
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => handleDelete(doc.MED_DOC_ID)}
                            className="p-1 rounded border border-red-200 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
