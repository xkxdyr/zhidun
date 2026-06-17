import { Component, type ReactNode, type ErrorInfo } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** 自定义回退 UI，不提供则使用默认 */
  fallback?: ReactNode;
  /** 发生错误时的回调 */
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  /** 是否在开发环境显示错误详情 */
  showDetail?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary]', error, errorInfo.componentStack);
    this.props.onError?.(error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 320,
            padding: 40,
            textAlign: 'center',
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(239,68,68,0.08)',
              marginBottom: 16,
            }}
          >
            <AlertTriangle size={28} style={{ color: '#ef4444' }} />
          </div>
          <h2 style={{ fontSize: 17, fontWeight: 600, margin: '0 0 8px', color: 'var(--foreground, #1a1a2e)' }}>
            页面加载出错
          </h2>
          <p style={{ fontSize: 13, color: 'var(--muted-foreground, #6b7280)', margin: '0 0 20px', maxWidth: 360, lineHeight: 1.6 }}>
            很抱歉，此页面遇到了意外错误。请尝试刷新页面，或联系管理员。
          </p>
          {(import.meta.env.DEV || this.props.showDetail) && this.state.error && (
            <div
              style={{
                maxWidth: 480,
                padding: '12px 16px',
                borderRadius: 8,
                background: 'rgba(239,68,68,0.06)',
                border: '1px solid rgba(239,68,68,0.15)',
                marginBottom: 16,
                textAlign: 'left',
                fontSize: 11,
                fontFamily: 'monospace',
                color: '#ef4444',
                wordBreak: 'break-all',
                lineHeight: 1.5,
                maxHeight: 120,
                overflow: 'auto',
              }}
            >
              {this.state.error.message}
            </div>
          )}
          <button
            onClick={this.handleReset}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 20px',
              borderRadius: 8,
              border: 'none',
              fontSize: 13,
              fontWeight: 500,
              color: '#fff',
              background: 'var(--primary, #4F6EF7)',
              cursor: 'pointer',
              transition: 'opacity 0.2s',
            }}
            onMouseEnter={e => (e.currentTarget.style.opacity = '0.9')}
            onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
          >
            <RefreshCw size={14} />
            重新加载
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

/**
 * 页面级 Loading 骨架屏
 * 兼顾 MUI 和 Tailwind 项目
 */
export function PageLoading({ label = '加载中...' }: { label?: string }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 320,
        gap: 16,
        padding: 40,
      }}
    >
      <div
        className="skeleton-shimmer"
        style={{
          width: 48,
          height: 48,
          borderRadius: 12,
        }}
      />
      <div
        className="skeleton-shimmer"
        style={{
          width: 160,
          height: 14,
          borderRadius: 4,
        }}
      />
      <p style={{ fontSize: 12, color: 'var(--muted-foreground, #9ca3af)', margin: 0 }}>{label}</p>
    </div>
  );
}
