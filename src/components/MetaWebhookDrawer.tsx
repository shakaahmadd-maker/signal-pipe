import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';

interface MetaWebhookDrawerProps {
  open: boolean;
  onClose: () => void;
  onWebhookSimulated?: () => void;
}

export function MetaWebhookDrawer({
  open,
  onClose,
  onWebhookSimulated,
}: MetaWebhookDrawerProps) {
  const [callbackUrl, setCallbackUrl] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [envStatus, setEnvStatus] = useState({
    verifyTokenConfigured: false,
    appSecretConfigured: false,
    pageAccessTokenConfigured: false,
    n8nWebhookConfigured: false,
  });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [challengeOutput, setChallengeOutput] = useState<string | null>(null);

  const [scenario, setScenario] = useState<'ig_comment' | 'fb_comment' | 'ig_dm' | 'fb_dm'>(
    'ig_comment'
  );
  const [tamperSig, setTamperSig] = useState(false);
  const [sigResult, setSigResult] = useState<{
    ok: boolean;
    message: string;
    sentSignature?: string;
    actionsCount?: number;
  } | null>(null);
  const [testingSig, setTestingSig] = useState(false);

  const [tokenInput, setTokenInput] = useState('');
  const [tokenPlatform, setTokenPlatform] = useState('instagram-graph');
  const [tokenResult, setTokenResult] = useState<{ valid: boolean; message: string } | null>(null);
  const [testingToken, setTestingToken] = useState(false);

  useEffect(() => {
    if (!open) return;
    api
      .getMetaWebhookConfig()
      .then((cfg) => {
        setCallbackUrl(cfg.callbackUrl);
        setVerifyToken(cfg.verifyTokenPreview);
        setEnvStatus({
          verifyTokenConfigured: cfg.verifyTokenConfigured,
          appSecretConfigured: cfg.appSecretConfigured,
          pageAccessTokenConfigured: cfg.pageAccessTokenConfigured,
          n8nWebhookConfigured: cfg.n8nWebhookConfigured,
        });
      })
      .catch(() => {
        setCallbackUrl(`${window.location.origin}/api/webhooks/meta`);
      });
  }, [open]);

  if (!open) return null;

  const copyText = async (key: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleGenerateToken = async () => {
    const res = await api.generateVerifyToken();
    setVerifyToken(res.verifyToken);
    setChallengeOutput(null);
  };

  const handleTestChallenge = async () => {
    const challenge = `challenge_${Date.now()}`;
    const url = `/api/webhooks/meta?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(
      verifyToken
    )}&hub.challenge=${encodeURIComponent(challenge)}`;
    const res = await fetch(url);
    const body = await res.text();
    if (res.ok && body === challenge) {
      setChallengeOutput(`HTTP 200 OK · Challenge echoed verbatim (${body})`);
    } else {
      setChallengeOutput(
        `HTTP ${res.status} · ${body} (Set META_WEBHOOK_VERIFY_TOKEN in .env to match your generated token)`
      );
    }
  };

  const handleRunSignatureTest = async () => {
    setTestingSig(true);
    setSigResult(null);
    try {
      const res = await api.testMetaSignature({
        scenario,
        tamperSignature: tamperSig,
        ingestEvent: true,
      });
      setSigResult({
        ok: res.signatureVerified,
        message: res.signatureVerified
          ? `X-Hub-Signature-256 verified via HMAC SHA-256. Captured ${res.processedCount} event and ran ${res.autoActions?.length ?? 0} compliant automation action(s).`
          : 'Signature rejected.',
        sentSignature: res.sentSignature,
        actionsCount: res.autoActions?.length ?? 0,
      });
      if (res.signatureVerified && onWebhookSimulated) {
        onWebhookSimulated();
      }
    } catch (err) {
      setSigResult({
        ok: false,
        message: (err as Error).message,
      });
    } finally {
      setTestingSig(false);
    }
  };

  const handleTestAccessToken = async () => {
    setTestingToken(true);
    setTokenResult(null);
    try {
      const res = await api.testMetaAccessToken(tokenPlatform, tokenInput);
      setTokenResult({ valid: res.valid, message: res.message });
      if (res.valid) {
        setTokenInput('');
      }
    } catch (err) {
      setTokenResult({ valid: false, message: (err as Error).message });
    } finally {
      setTestingToken(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Meta Webhook and Credential Drawer"
    >
      <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-xl border-l border-slate-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Meta Webhook &amp; Credential Drawer
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Instagram Graph API · Facebook Pages · X-Hub-Signature-256 Verification
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8">
          {/* 1. Callback URL & Verify Token */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                1. HTTPS Callback URL &amp; Verify Token
              </h3>
              <span className="text-xs text-slate-500 font-mono">GET /api/webhooks/meta</span>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">
                Auto-Generated Callback URL
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={callbackUrl}
                  className="flex-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800"
                />
                <button
                  type="button"
                  onClick={() => copyText('callback', callbackUrl)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'callback' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === 'callback' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">
                META_WEBHOOK_VERIFY_TOKEN
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  className="flex-1 rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={handleGenerateToken}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Generate
                </button>
                <button
                  type="button"
                  onClick={() => copyText('verify', verifyToken)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'verify' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <p className="text-xs text-slate-500">
                Server env: {envStatus.verifyTokenConfigured ? 'META_WEBHOOK_VERIFY_TOKEN set' : 'Using demo token until .env configured'}
              </p>
              <button
                type="button"
                onClick={handleTestChallenge}
                className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
              >
                Run GET Challenge Check
              </button>
            </div>
            {challengeOutput && (
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700">
                {challengeOutput}
              </div>
            )}
          </section>

          <hr className="border-slate-200" />

          {/* 2. HMAC SHA-256 Signature Verification Tester */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                2. APP_SECRET HMAC SHA-256 Signature Tester
              </h3>
              <span className="text-xs text-slate-500 font-mono">X-Hub-Signature-256</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Signs a realistic Meta webhook payload with your server-side <span className="font-mono">META_APP_SECRET</span> and posts it through the real verification, keyword-matching, and compliance pipeline.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Event Scenario
                </label>
                <select
                  value={scenario}
                  onChange={(e) =>
                    setScenario(e.target.value as 'ig_comment' | 'fb_comment' | 'ig_dm' | 'fb_dm')
                  }
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  <option value="ig_comment">Instagram Reel Comment (GUIDE)</option>
                  <option value="fb_comment">Facebook Page Comment (PRICE)</option>
                  <option value="ig_dm">Instagram Direct Message (24h)</option>
                  <option value="fb_dm">Facebook Messenger DM (24h)</option>
                </select>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pb-2">
                  <input
                    type="checkbox"
                    checked={tamperSig}
                    onChange={(e) => setTamperSig(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  Tamper signature (verify 401 block)
                </label>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRunSignatureTest}
              disabled={testingSig}
              className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="h-4 w-4" />
              {testingSig ? 'Verifying Signature...' : 'Send Signed Webhook Test'}
            </button>

            {sigResult && (
              <div
                className={`rounded-md border px-3.5 py-3 text-xs space-y-1.5 ${
                  sigResult.ok
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                    : 'border-red-200 bg-red-50/70 text-red-900'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {sigResult.ok ? (
                    <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-red-600 shrink-0" />
                  )}
                  <span>{sigResult.ok ? 'Signature Valid' : 'Signature Rejected (401)'}</span>
                </div>
                <p>{sigResult.message}</p>
                {sigResult.sentSignature && (
                  <p className="font-mono text-[11px] opacity-80 break-all">
                    Header: {sigResult.sentSignature}
                  </p>
                )}
              </div>
            )}
          </section>

          <hr className="border-slate-200" />

          {/* 3. Page / IG Access Token Diagnostics */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                3. Page / IG Graph Access Token Tester
              </h3>
              <span className="text-xs text-slate-500">AES-256-GCM Server Encryption</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Validate a long-lived Meta Page or Instagram Access Token against <span className="font-mono">graph.facebook.com/v22.0/me</span>. Verified tokens are encrypted at rest on the server and never stored in browser storage.
            </p>

            <div className="space-y-2.5">
              <select
                value={tokenPlatform}
                onChange={(e) => setTokenPlatform(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
              >
                <option value="instagram-graph">Instagram Graph API (Business/Creator)</option>
                <option value="facebook-pages">Facebook Pages API</option>
              </select>
              <input
                type="password"
                placeholder="Paste Meta Page or Instagram Access Token (EAAG...)"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={handleTestAccessToken}
                disabled={testingToken || !tokenInput.trim()}
                className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {testingToken ? 'Testing Graph API...' : 'Validate Token with Graph API'}
              </button>
            </div>

            {tokenResult && (
              <div
                className={`rounded-md border px-3.5 py-2.5 text-xs ${
                  tokenResult.valid
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {tokenResult.message}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
