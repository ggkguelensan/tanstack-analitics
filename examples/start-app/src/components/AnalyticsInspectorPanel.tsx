import { useStore } from '@tanstack/react-store';
import { useAnalyticsScope } from 'tanstack-analitics/react';
import {
  analyticsInspectorStore,
  clearInspectorLog,
  type AppAnalyticsContext,
} from '@/integrations/analytics';

export function AnalyticsInspectorPanel() {
  const scope = useAnalyticsScope<AppAnalyticsContext>();
  const appState = useStore(scope.appStore);
  const { evaluations, deliveries } = useStore(analyticsInspectorStore);

  return (
    <aside
      style={{
        background: '#0f172a',
        color: '#e2e8f0',
        borderRadius: 12,
        padding: 16,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        maxHeight: '85vh',
        overflow: 'auto',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <strong style={{ fontSize: 14, color: '#38bdf8' }}>
          Live Analytics Inspector
        </strong>
        <button
          type="button"
          onClick={clearInspectorLog}
          style={{
            background: '#1e293b',
            color: '#cbd5e1',
            border: '1px solid #334155',
            borderRadius: 6,
            padding: '4px 8px',
            cursor: 'pointer',
            fontSize: 11,
          }}
        >
          Clear log
        </button>
      </div>

      <div
        style={{
          background: '#1e293b',
          padding: 10,
          borderRadius: 8,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 6,
        }}
      >
        <div>
          <span style={{ color: '#94a3b8' }}>launchId: </span>
          <span style={{ color: '#f8fafc' }}>{appState.launchId}</span>
        </div>
        <div>
          <span style={{ color: '#94a3b8' }}>visitId: </span>
          <span style={{ color: '#facc15', fontWeight: 700 }}>
            {appState.visitId}
          </span>
        </div>
        <div>
          <span style={{ color: '#94a3b8' }}>pathname: </span>
          <span style={{ color: '#f8fafc' }}>{appState.pathname}</span>
        </div>
        <div>
          <span style={{ color: '#94a3b8' }}>locale: </span>
          <select
            value={appState.locale}
            onChange={(e) =>
              scope.setApp({
                locale: e.target.value as AppAnalyticsContext['locale'],
              })
            }
            style={{
              background: '#0f172a',
              color: '#f8fafc',
              border: '1px solid #475569',
              borderRadius: 4,
              padding: '1px 4px',
            }}
          >
            <option value="ru">ru</option>
            <option value="kk">kk</option>
            <option value="en">en</option>
          </select>
        </div>
      </div>

      <div>
        <div style={{ color: '#94a3b8', marginBottom: 6 }}>
          Identity Evaluations ({evaluations.length}) — hashKey dedupe
        </div>
        {evaluations.length === 0 ? (
          <div style={{ color: '#64748b' }}>
            Interact with the app to emit domain facts...
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {evaluations.map((entry) => {
              const badgeColor =
                entry.status === 'sent'
                  ? '#22c55e'
                  : entry.status.startsWith('deduped')
                    ? '#f59e0b'
                    : '#94a3b8';

              return (
                <div
                  key={entry.id}
                  style={{
                    background: '#1e293b',
                    borderLeft: `3px solid ${badgeColor}`,
                    padding: '6px 8px',
                    borderRadius: 4,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      marginBottom: 4,
                    }}
                  >
                    <span style={{ color: badgeColor, fontWeight: 700 }}>
                      {entry.status.toUpperCase()}
                    </span>
                    <span style={{ color: '#64748b' }}>{entry.timestamp}</span>
                  </div>
                  {entry.key && (
                    <div style={{ color: '#cbd5e1', wordBreak: 'break-all' }}>
                      key: {JSON.stringify(entry.key)}
                    </div>
                  )}
                  {entry.value !== undefined && (
                    <div style={{ color: '#a5b4fc' }}>
                      value: {JSON.stringify(entry.value)}
                    </div>
                  )}
                  {entry.deliveredTo.length > 0 && (
                    <div style={{ color: '#38bdf8', marginTop: 2 }}>
                      → {entry.deliveredTo.join(', ')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <div style={{ color: '#94a3b8', marginBottom: 6 }}>
          Vendor Adapter Calls ({deliveries.length})
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {deliveries.map((d) => (
            <div
              key={d.id}
              style={{
                background: '#020617',
                border: '1px solid #1e293b',
                padding: '6px 8px',
                borderRadius: 4,
              }}
            >
              <div style={{ color: '#c084fc', fontWeight: 600 }}>
                [{d.vendor}] {d.summary}
              </div>
              <pre
                style={{
                  margin: '4px 0 0',
                  whiteSpace: 'pre-wrap',
                  color: '#94a3b8',
                  fontSize: 11,
                }}
              >
                {JSON.stringify(d.payload, null, 2)}
              </pre>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
