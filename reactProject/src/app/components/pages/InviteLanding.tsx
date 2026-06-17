import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router';
import { Shield, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { useAppStore } from '../../store/appStore';

export default function InviteLanding() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { state, redeemInviteCode, refreshProfile } = useAppStore();
  const refCode = (searchParams.get('ref') || '').trim();
  const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'no_code'>(
    refCode ? 'loading' : 'no_code'
  );
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!refCode) return;

    async function processInvite() {
      try {
        // 如果用户未登录，跳转到登录页，带上 ref 参数
        if (!state.userId) {
          navigate(`/login?ref=${encodeURIComponent(refCode)}&from=invite`, { replace: true });
          return;
        }

        // 已登录用户尝试兑换
        const result = await redeemInviteCode(refCode);
        setStatus('success');
        setMessage(result?.message || `成功绑定邀请码！获得积分奖励`);
        
        // 3秒后跳转到首页
        setTimeout(() => {
          navigate('/', { replace: true });
        }, 3000);
      } catch (e: any) {
        setStatus('error');
        setMessage(e.message || '邀请码无效或已过期');
      }
    }

    processInvite();
  }, [refCode, state.userId]);

  if (!refCode) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--background)' }}>
        <div className="text-center px-6 py-12 max-w-md">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl flex items-center justify-center" style={{ background: 'var(--muted)' }}>
            <AlertCircle size={32} style={{ color: 'var(--muted-foreground)' }} />
          </div>
          <h2 className="text-xl font-bold mb-2" style={{ color: 'var(--foreground)' }}>无效的邀请链接</h2>
          <p className="text-sm mb-6" style={{ color: 'var(--muted-foreground)' }}>
            邀请链接缺少邀请码参数，请联系好友重新发送邀请。
          </p>
          <button
            onClick={() => navigate('/')}
            className="px-6 py-2.5 rounded-xl text-sm font-medium text-white transition-all hover:scale-[1.02]"
            style={{ background: 'var(--primary-gradient)' }}
          >
            返回首页
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--background)' }}>
      <div className="text-center px-6 py-12 max-w-md">
        {/* Logo */}
        <div
          className="w-20 h-20 mx-auto mb-6 rounded-2xl flex items-center justify-center"
          style={{ background: 'var(--primary-gradient)' }}
        >
          <Shield size={36} className="text-white" />
        </div>

        {status === 'loading' && (
          <>
            <Loader2 size={36} className="animate-spin mx-auto mb-4" style={{ color: 'var(--primary)' }} />
            <h2 className="text-xl font-bold mb-2" style={{ color: 'var(--foreground)' }}>正在处理邀请...</h2>
            <p className="text-sm" style={{ color: 'var(--muted-foreground)' }}>
              正在验证邀请码 {refCode}
            </p>
          </>
        )}

        {status === 'success' && (
          <>
            <CheckCircle size={48} className="mx-auto mb-4" style={{ color: '#059669' }} />
            <h2 className="text-xl font-bold mb-2" style={{ color: 'var(--foreground)' }}>邀请成功！</h2>
            <p className="text-sm mb-4" style={{ color: 'var(--muted-foreground)' }}>
              {message}
            </p>
            <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
              即将跳转到首页...
            </p>
            <button
              onClick={() => navigate('/')}
              className="mt-4 px-6 py-2.5 rounded-xl text-sm font-medium text-white transition-all hover:scale-[1.02]"
              style={{ background: 'var(--primary-gradient)' }}
            >
              前往首页
            </button>
          </>
        )}

        {status === 'error' && (
          <>
            <AlertCircle size={48} className="mx-auto mb-4" style={{ color: 'var(--destructive)' }} />
            <h2 className="text-xl font-bold mb-2" style={{ color: 'var(--foreground)' }}>绑定失败</h2>
            <p className="text-sm mb-6" style={{ color: 'var(--muted-foreground)' }}>
              {message}
            </p>
            <button
              onClick={() => navigate('/')}
              className="px-6 py-2.5 rounded-xl text-sm font-medium text-white transition-all hover:scale-[1.02]"
              style={{ background: 'var(--primary-gradient)' }}
            >
              返回首页
            </button>
          </>
        )}
      </div>
    </div>
  );
}
