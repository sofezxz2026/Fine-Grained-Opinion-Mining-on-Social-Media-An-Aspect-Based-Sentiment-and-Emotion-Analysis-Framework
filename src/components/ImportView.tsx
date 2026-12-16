import { useState } from 'react';
import { Copy, PlugZap, ScanText, UserCheck } from 'lucide-react';
import type {
  ImportPlatform,
  SocialProviderStatus,
} from '../utils/socialImportTypes';

interface ImportViewProps {
  providers: SocialProviderStatus[];
  expandedSetup: ImportPlatform | null;
  oauthNotice: string | null;
  onExpandedSetupChange: (platform: ImportPlatform | null) => void;
  onConnectOAuth: (platform: ImportPlatform) => void;
  onDisconnectOAuth: (platform: ImportPlatform) => void;
  onImportConnectedAccount: (platform: ImportPlatform) => void;
  onGoToAnalyzeImport: () => void;
}

export function ImportView({
  providers,
  expandedSetup,
  oauthNotice,
  onExpandedSetupChange,
  onConnectOAuth,
  onDisconnectOAuth,
  onImportConnectedAccount,
  onGoToAnalyzeImport,
}: ImportViewProps) {
  const [copiedCallback, setCopiedCallback] = useState<ImportPlatform | null>(
    null
  );

  const handleCopyCallback = async (
    targetPlatform: ImportPlatform,
    callbackUrl: string
  ) => {
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopiedCallback(targetPlatform);
      window.setTimeout(() => setCopiedCallback(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Connected Accounts & OAuth Setup */}
      <div className="lg:col-span-7">
        <section
          aria-label="Social media API and OAuth accounts"
          className="bg-[#ffffff] rounded-[24px] border border-[#000000] p-6"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#000000]">
            <h2 className="font-display text-base font-bold text-[#000000]">
              Connected Accounts &amp; API Status
            </h2>
            <PlugZap className="h-4 w-4 text-[#000000]" aria-hidden="true" />
          </div>

          {oauthNotice && (
            <div
              role="status"
              className="mt-3 rounded-[16px] border border-[#000000] bg-[#ffd731] px-3.5 py-2 text-xs font-bold text-[#000000]"
            >
              {oauthNotice}
            </div>
          )}

          <div className="mt-2 divide-y divide-[#000000]/15">
            {providers.map((provider) => {
              const isSetupOpen = expandedSetup === provider.platform;
              return (
                <div key={provider.platform} className="py-4 first:pt-2 last:pb-0">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-[#000000]">
                          {provider.platform === 'X'
                            ? 'X (Twitter)'
                            : provider.platform}
                        </span>
                        <span aria-hidden="true" className="text-[#000000]/40">
                          ·
                        </span>
                        {provider.connectedAccount ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#000000] bg-[#55db9c] px-2.5 py-0.5 text-xs font-bold text-[#000000]">
                            <UserCheck className="h-3 w-3" aria-hidden="true" />
                            @{provider.connectedAccount.username}
                          </span>
                        ) : provider.oauthConfigured || provider.apiKeyConfigured ? (
                          <span className="rounded-full border border-[#000000] bg-[#dceeff] px-2.5 py-0.5 text-xs font-bold text-[#000000]">
                            API Ready
                          </span>
                        ) : provider.publicPostImportSupported ? (
                          <span className="rounded-full border border-[#000000] bg-[#e9e9e9] px-2.5 py-0.5 text-xs font-bold text-[#000000]">
                            Public URLs Ready
                          </span>
                        ) : (
                          <span className="rounded-full border border-[#000000] bg-[#e9ccff] px-2.5 py-0.5 text-xs font-bold text-[#000000]">
                            OAuth Required
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#000000]/75">
                        {provider.connectedAccount
                          ? `Connected as ${provider.connectedAccount.displayName}`
                          : provider.publicAccountImportSupported
                            ? 'Supports public URLs and @handle feeds'
                            : provider.publicPostImportSupported
                              ? 'Supports public post URLs; OAuth unlocks account feeds'
                              : 'Connect via OAuth or token to import posts & comments'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {provider.connectedAccount ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onImportConnectedAccount(provider.platform)
                            }
                            className="rounded-full border border-[#000000] bg-[#000000] px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#5c4ade] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
                          >
                            Import feed
                          </button>
                          <button
                            type="button"
                            onClick={() => onDisconnectOAuth(provider.platform)}
                            className="rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1.5 text-xs font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#e9e9e9] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
                          >
                            Disconnect
                          </button>
                        </>
                      ) : provider.oauthConfigured ? (
                        <button
                          type="button"
                          onClick={() => onConnectOAuth(provider.platform)}
                          className="rounded-full border border-[#000000] bg-[#000000] px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#5c4ade] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
                        >
                          Connect
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onExpandedSetupChange(
                              isSetupOpen ? null : provider.platform
                            )
                          }
                          className="rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1.5 text-xs font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#ffd731] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
                        >
                          {isSetupOpen ? 'Hide setup' : 'API setup'}
                        </button>
                      )}
                    </div>
                  </div>

                  {isSetupOpen && (
                    <div className="mt-3 rounded-[16px] border border-[#000000] bg-[#e9ccff]/55 p-3.5 text-xs text-[#000000] space-y-2.5">
                      <div>
                        <span className="font-bold text-[#000000]">
                          Secrets / Env Vars:
                        </span>{' '}
                        <code className="text-[11px] font-mono-num bg-[#ffffff] px-2 py-0.5 rounded-full border border-[#000000]">
                          {provider.envVars.join(', ')}
                        </code>
                      </div>
                      <div>
                        <span className="font-bold text-[#000000] block mb-1">
                          OAuth Callback URL:
                        </span>
                        <div className="flex items-center gap-2">
                          <code className="flex-1 truncate rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1 text-[11px] font-mono-num text-[#000000]">
                            {provider.callbackUrl}
                          </code>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyCallback(
                                provider.platform,
                                provider.callbackUrl
                              )
                            }
                            aria-label={`Copy ${provider.platform} callback URL`}
                            className="inline-flex items-center gap-1 rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#ffd731] cursor-pointer"
                          >
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            {copiedCallback === provider.platform
                              ? 'Copied'
                              : 'Copy'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right Column: Quick Link back to Analyze Import Form + Platform Capabilities */}
      <div className="lg:col-span-5 space-y-5">
        <section
          aria-label="How to import social posts"
          className="bg-[#dceeff] rounded-[24px] border border-[#000000] p-6"
        >
          <h2 className="font-display text-base font-bold text-[#000000] pb-3 border-b border-[#000000]">
            Importing Posts &amp; Accounts
          </h2>
          <p className="mt-3 text-xs leading-relaxed text-[#000000]">
            The <strong className="font-bold">Import Social Post or Account</strong> form is available directly on the <strong className="font-bold">Analyze</strong> page so imported videos, posts, and account feeds run through the full NLP pipeline immediately.
          </p>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#000000] list-disc pl-4">
            <li>
              <strong className="font-bold">YouTube:</strong> Public video URLs and public <span className="font-mono-num font-bold">@handle</span> channels work without extra keys. Add <span className="font-mono-num font-bold">YOUTUBE_API_KEY</span> to also pull top video comments.
            </li>
            <li>
              <strong className="font-bold">X (Twitter):</strong> Public post links work via oEmbed. Add an X Bearer Token or OAuth credentials to pull account timelines.
            </li>
            <li>
              <strong className="font-bold">TikTok &amp; Instagram:</strong> Public TikTok post links import metadata automatically; connect OAuth on the left for full TikTok or Instagram account feeds.
            </li>
          </ul>
          <button
            type="button"
            onClick={onGoToAnalyzeImport}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#000000] bg-[#000000] px-4 py-2 text-xs font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#5c4ade] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
          >
            <ScanText className="h-3.5 w-3.5" aria-hidden="true" />
            Open Import on Analyze
          </button>
        </section>
      </div>
    </div>
  );
}
