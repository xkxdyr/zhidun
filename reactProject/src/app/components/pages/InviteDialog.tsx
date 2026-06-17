import { useState, useEffect } from 'react';
import { X, Copy, Share2, Users, Gift, Link, Check, Loader2, UserPlus } from 'lucide-react';
import { useAppStore } from '../../store/appStore';

interface InviteDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function InviteDialog({ isOpen, onClose }: InviteDialogProps) {
  const { state, getInviteInfo, redeemInviteCode, refreshProfile } = useAppStore();
  const [inviteData, setInviteData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [redeemCode, setRedeemCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [redeemMsg, setRedeemMsg] = useState('');
  const [redeemError, setRedeemError] = useState('');

  useEffect(() => {
    if (isOpen && state.userId) {
      loadInviteInfo();
      refreshProfile(); // 同步刷新用户资料，确保积分显示最新
    }
  }, [isOpen, state.userId]);

  async function loadInviteInfo() {
    setLoading(true);
    const data = await getInviteInfo();
    setInviteData(data);
    setLoading(false);
  }

  const inviteUrl = `${window.location.origin}/invite?ref=${encodeURIComponent(state.refCode || inviteData?.ref_code || '')}`;

  async function handleCopyCode() {
    const code = state.refCode || inviteData?.ref_code || '';
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const input = document.createElement('input');
      input.value = code;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const input = document.createElement('input');
      input.value = inviteUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  async function handleShare() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: '加入智盾反诈，一起守护安全！',
          text: `我正在使用智盾反诈平台，输入邀请码 ${state.refCode || inviteData?.ref_code || ''} 即可获得积分奖励！`,
          url: inviteUrl,
        });
      } catch {}
    } else {
      handleCopyLink();
    }
  }

  async function handleRedeemCode() {
    if (!redeemCode.trim()) return;
    setRedeeming(true);
    setRedeemMsg('');
    setRedeemError('');
    try {
      const result = await redeemInviteCode(redeemCode.trim());
      setRedeemMsg(result?.message || `成功绑定邀请码！获得 ${result?.reward_points || 30} 积分`);
      setRedeemCode('');
      // 刷新邀请信息
      await loadInviteInfo();
    } catch (e: any) {
      setRedeemError(e.message || '邀请码无效或已被使用');
    } finally {
      setRedeeming(false);
    }
  }

  if (!isOpen) return null;

  const code = state.refCode || inviteData?.ref_code || '';
  const invitedUsers = inviteData?.invited_users || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={onClose}>
      <div
        className="relative w-full max-w-md max-h-[85vh] bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-6 py-5 flex items-center justify-between flex-shrink-0"
          style={{ background: 'var(--primary-gradient, linear-gradient(135deg, #667eea 0%, #764ba2 100%))' }}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
              <UserPlus size={20} className="text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">邀请好友反诈</h2>
              <p className="text-xs text-white/70">守护身边人，人人有责</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            <X size={16} className="text-white" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 size={32} className="animate-spin text-gray-400" />
            </div>
          ) : (
            <>
              {/* 邀请码展示 */}
              <div className="rounded-xl p-4 border" style={{ borderColor: 'var(--border)' }}>
                <p className="text-xs font-medium mb-2" style={{ color: 'var(--muted-foreground)' }}>
                  我的邀请码
                </p>
                <div className="flex items-center gap-3">
                  <div
                    className="flex-1 px-4 py-3 rounded-lg text-center text-2xl font-bold tracking-[0.3em] font-mono select-all"
                    style={{ background: 'var(--muted)', color: 'var(--foreground)' }}
                  >
                    {code || '---'}
                  </div>
                  <button
                    onClick={handleCopyCode}
                    className="flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center transition-all duration-200 hover:scale-105"
                    style={{ background: 'var(--primary-gradient)' }}
                  >
                    {copied ? <Check size={16} className="text-white" /> : <Copy size={16} className="text-white" />}
                  </button>
                </div>
              </div>

              {/* 分享操作 */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={handleCopyLink}
                  className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 hover:scale-[1.02]"
                  style={{ background: 'var(--muted)', color: 'var(--foreground)' }}
                >
                  <Link size={16} />
                  复制链接
                </button>
                <button
                  onClick={handleShare}
                  className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium text-white transition-all duration-200 hover:scale-[1.02]"
                  style={{ background: 'var(--primary-gradient)' }}
                >
                  <Share2 size={16} />
                  分享好友
                </button>
              </div>

              {/* 奖励说明 */}
              <div
                className="rounded-xl p-4 flex items-start gap-3"
                style={{ background: 'var(--muted)' }}
              >
                <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(245,158,11,0.2)' }}>
                  <Gift size={16} className="text-amber-500" />
                </div>
                <div className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                  <p className="font-semibold mb-1" style={{ color: 'var(--foreground)' }}>邀请奖励规则</p>
                  <p>好友通过邀请码注册后，双方各获得 <strong style={{ color: 'var(--primary)' }}>30 积分</strong></p>
                  <p>邀请满 5 人解锁 <strong>🤝 防诈使者</strong> 勋章</p>
                  <p>邀请满 20 人解锁 <strong>📢 反诈传播大使</strong> 勋章</p>
                </div>
              </div>

              {/* 输入别人的邀请码 */}
              <div className="rounded-xl p-4 border" style={{ borderColor: 'var(--border)' }}>
                <p className="text-xs font-medium mb-3" style={{ color: 'var(--muted-foreground)' }}>
                  我有邀请码
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={redeemCode}
                    onChange={(e) => { setRedeemCode(e.target.value); setRedeemError(''); setRedeemMsg(''); }}
                    placeholder="输入好友的邀请码"
                    className="flex-1 px-3 py-2.5 rounded-lg text-sm border outline-none transition-colors"
                    style={{
                      background: 'var(--muted)',
                      borderColor: redeemError ? 'var(--destructive)' : 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                    maxLength={20}
                  />
                  <button
                    onClick={handleRedeemCode}
                    disabled={!redeemCode.trim() || redeeming}
                    className="px-4 py-2.5 rounded-lg text-sm font-medium text-white transition-all duration-200 disabled:opacity-50 hover:scale-[1.02] flex-shrink-0"
                    style={{ background: redeemCode.trim() ? 'var(--primary-gradient)' : 'var(--muted)' }}
                  >
                    {redeeming ? <Loader2 size={16} className="animate-spin" /> : '兑换'}
                  </button>
                </div>
                {redeemMsg && (
                  <p className="mt-2 text-xs font-medium" style={{ color: '#059669' }}>{redeemMsg}</p>
                )}
                {redeemError && (
                  <p className="mt-2 text-xs" style={{ color: 'var(--destructive)' }}>{redeemError}</p>
                )}
              </div>

              {/* 邀请统计 */}
              <div className="flex items-center justify-between rounded-xl px-4 py-3" style={{ background: 'var(--muted)' }}>
                <div className="flex items-center gap-2">
                  <Users size={16} style={{ color: 'var(--primary)' }} />
                  <span className="text-sm" style={{ color: 'var(--muted-foreground)' }}>已邀请好友</span>
                </div>
                <span className="text-lg font-bold" style={{ color: 'var(--primary)' }}>
                  {inviteData?.invite_count || state.inviteCount || 0} 人
                </span>
              </div>

              {/* 已邀请好友列表 */}
              {invitedUsers.length > 0 && (
                <div>
                  <p className="text-xs font-medium mb-2" style={{ color: 'var(--muted-foreground)' }}>
                    最近邀请的好友
                  </p>
                  <div className="space-y-2 max-h-32 overflow-y-auto">
                    {invitedUsers.map((u: any, idx: number) => (
                      <div key={u.id || idx} className="flex items-center gap-2 px-3 py-2 rounded-lg" style={{ background: 'var(--muted)' }}>
                        <div
                          className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                          style={{ background: 'var(--primary-gradient)' }}
                        >
                          {u.avatar ? (
                            <img src={u.avatar} alt="" className="w-7 h-7 rounded-full" />
                          ) : (
                            (u.username || '?')[0]
                          )}
                        </div>
                        <span className="text-sm flex-1 truncate" style={{ color: 'var(--foreground)' }}>
                          {u.username || '未知用户'}
                        </span>
                        <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                          +30分
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
