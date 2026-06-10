import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Gamepad2, Clock, Trophy, CheckCircle, XCircle,
  ChevronRight, RotateCcw, Zap, ArrowLeft,
} from 'lucide-react';
import { fetchScenarios, Scenario, ScenarioStep, ScenarioChoice } from '../../data/scenarios';
import { useAppStore } from '../../store/appStore';
import { api, endpoints } from '../../../shared/services/apiService';

const difficultyMap = {
  easy: { label: '入门', color: '#10b981', bg: 'rgba(16,185,129,0.1)' },
  medium: { label: '进阶', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  hard: { label: '高难', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
};

function ScenarioCard({ scenario, completed, onStart }: { scenario: Scenario; completed: boolean; onStart: () => void }) {
  const diff = difficultyMap[scenario.difficulty];
  return (
    <div
      className="rounded-2xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
      style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
    >
      <div className="p-4 md:p-5">
        <div className="flex items-start justify-between mb-3">
          <div className="text-3xl">{scenario.emoji}</div>
          {completed && (
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium"
              style={{ background: 'rgba(16,185,129,0.1)', color: '#10b981', border: '1px solid rgba(16,185,129,0.3)' }}>
              <CheckCircle size={11} /> 已完成
            </div>
          )}
        </div>
        <h3 className="font-semibold text-sm mb-1" style={{ color: 'var(--foreground)' }}>{scenario.title}</h3>
        <p className="text-xs opacity-60 leading-relaxed mb-3" style={{ color: 'var(--muted-foreground)' }}>
          {scenario.description}
        </p>
        <div className="flex items-center gap-2 mb-4 flex-wrap">
          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium"
            style={{ background: diff.bg, color: diff.color, border: `1px solid ${diff.color}30` }}>
            {diff.label}
          </span>
          <span className="flex items-center gap-1 text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>
            <Clock size={10} /> {scenario.estimatedMinutes}分钟
          </span>
          <span className="flex items-center gap-1 text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>
            <Zap size={10} /> {scenario.totalPoints}积分
          </span>
        </div>
        <button onClick={onStart}
          className="w-full py-2.5 rounded-xl text-sm font-semibold transition-all hover:shadow-lg hover:scale-[1.01]"
          style={{
            background: completed
              ? 'var(--secondary)'
              : 'var(--primary-gradient)',
            color: completed ? 'var(--secondary-foreground)' : '#fff',
          }}>
          {completed ? '重新挑战' : '开始闯关'}
        </button>
      </div>
    </div>
  );
}

interface PlayState {
  currentStep: number;
  selectedChoice: ScenarioChoice | null;
  showFeedback: boolean;
  earnedPoints: number;
  correctCount: number;
}

function ScenarioPlayer({ scenario, onComplete, onExit }: { scenario: Scenario; onComplete: (points: number, correct: number) => void; onExit: () => void }) {
  const [play, setPlay] = useState<PlayState>({ currentStep: 0, selectedChoice: null, showFeedback: false, earnedPoints: 0, correctCount: 0 });
  const [finished, setFinished] = useState(false);
  const step: ScenarioStep = scenario.steps[play.currentStep];
  const isLast = play.currentStep === scenario.steps.length - 1;

  function selectChoice(choice: ScenarioChoice) {
    if (play.showFeedback) return;
    setPlay(p => ({ ...p, selectedChoice: choice, showFeedback: true }));
  }

  function next() {
    const earned = play.earnedPoints + (play.selectedChoice?.points ?? 0);
    const correct = play.correctCount + (play.selectedChoice?.isCorrect ? 1 : 0);
    if (isLast) {
      setFinished(true);
      setPlay(p => ({ ...p, earnedPoints: earned, correctCount: correct }));
      onComplete(earned, correct);
    } else {
      setPlay({ currentStep: play.currentStep + 1, selectedChoice: null, showFeedback: false, earnedPoints: earned, correctCount: correct });
    }
  }

  if (finished) {
    const totalCorrect = play.correctCount + (play.selectedChoice?.isCorrect ? 1 : 0);
    const totalPoints = play.earnedPoints + (play.selectedChoice?.points ?? 0);
    const allCorrect = totalCorrect === scenario.steps.length;
    return (
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="flex flex-col items-center justify-center h-full px-6 text-center">
        <div className="text-5xl mb-4">{allCorrect ? '🏆' : totalCorrect >= 2 ? '🥈' : '📚'}</div>
        <h2 className="text-xl font-extrabold mb-2" style={{ color: 'var(--foreground)' }}>
          {allCorrect ? '完美通关！' : '闯关完成'}
        </h2>
        <p className="text-sm opacity-60 leading-relaxed max-w-sm mb-6" style={{ color: 'var(--muted-foreground)' }}>
          {scenario.completionMessage}
        </p>
        <div className="grid grid-cols-2 gap-4 mb-8 w-full max-w-xs">
          <div className="rounded-2xl p-4 text-center" style={{ background: 'var(--primary-gradient-subtle)', border: '1px solid rgba(79,110,247,0.15)' }}>
            <div className="text-2xl font-extrabold" style={{ color: 'var(--primary)' }}>{totalPoints}</div>
            <div className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>获得积分</div>
          </div>
          <div className="rounded-2xl p-4 text-center" style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)' }}>
            <div className="text-2xl font-extrabold" style={{ color: '#10b981' }}>{totalCorrect}/{scenario.steps.length}</div>
            <div className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>正确回答</div>
          </div>
        </div>
        <div className="flex gap-3">
          <button onClick={onExit} className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all hover:opacity-70"
            style={{ border: '1px solid var(--border)', color: 'var(--foreground)' }}>返回列表</button>
          <button onClick={() => { setPlay({ currentStep: 0, selectedChoice: null, showFeedback: false, earnedPoints: 0, correctCount: 0 }); setFinished(false); }}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white flex items-center gap-2 transition-all hover:shadow-lg"
            style={{ background: 'var(--primary)' }}>
            <RotateCcw size={14} /> 再次挑战
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Progress */}
      <div className="flex-shrink-0 px-4 md:px-6 py-4" style={{ borderBottom: '1px solid var(--border)', background: 'var(--sidebar)' }}>
        <div className="flex items-center justify-between mb-3">
          <button onClick={onExit} className="flex items-center gap-1 text-xs font-medium hover:opacity-70"
            style={{ color: 'var(--muted-foreground)' }}>
            <ArrowLeft size={13} /> 退出
          </button>
          <div className="font-semibold text-sm" style={{ color: 'var(--foreground)' }}>{scenario.title}</div>
          <span className="text-xs opacity-50" style={{ color: 'var(--muted-foreground)' }}>
            <span className="font-bold" style={{ color: 'var(--primary)' }}>{play.currentStep + 1}</span>/{scenario.steps.length}
          </span>
        </div>
        <div className="flex gap-1">
          {scenario.steps.map((_, i) => (
            <div key={i} className="flex-1 h-1.5 rounded-full transition-all duration-300"
              style={{ background: i <= play.currentStep ? 'var(--primary)' : 'var(--border)' }} />
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-5">
        <AnimatePresence mode="wait">
          <motion.div key={play.currentStep} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
            <div className="mb-3 px-4 py-3 rounded-xl text-sm leading-relaxed italic"
              style={{ background: 'var(--secondary)', border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
              {step.narrative}
            </div>
            {step.scammerMessage && (
              <div className="mb-5 px-4 py-3 rounded-xl"
                style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.25)' }}>
                <div className="text-[11px] font-semibold mb-1" style={{ color: '#f59e0b' }}>⚠️ 对方说</div>
                <div className="text-sm leading-relaxed" style={{ color: 'var(--foreground)' }}>"{step.scammerMessage}"</div>
              </div>
            )}
            <div className="font-semibold text-sm mb-3" style={{ color: 'var(--foreground)' }}>{step.question}</div>
            <div className="space-y-2.5">
              {step.choices.map(choice => {
                const chosen = play.selectedChoice?.id === choice.id;
                const isCorrect = choice.isCorrect;
                const showResult = play.showFeedback;
                let borderColor = 'var(--border)';
                let bg = 'var(--card)';
                let icon = null;
                if (showResult && chosen) {
                  borderColor = isCorrect ? '#10b981' : '#ef4444';
                  bg = isCorrect ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.08)';
                  icon = isCorrect
                    ? <CheckCircle size={15} style={{ color: '#10b981' }} />
                    : <XCircle size={15} style={{ color: '#ef4444' }} />;
                } else if (showResult && isCorrect) {
                  borderColor = '#10b98140';
                  bg = 'rgba(16,185,129,0.04)';
                }
                return (
                  <div key={choice.id}>
                    <button onClick={() => selectChoice(choice)} disabled={play.showFeedback}
                      className="w-full text-left px-4 py-3 rounded-xl transition-all"
                      style={{ background: bg, border: `1px solid ${borderColor}`, opacity: play.showFeedback && !chosen && !isCorrect ? 0.5 : 1 }}>
                      <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold"
                          style={{ background: chosen ? 'var(--primary)' : 'var(--secondary)', color: chosen ? '#fff' : 'var(--muted-foreground)' }}>
                          {String.fromCharCode(65 + step.choices.indexOf(choice))}
                        </div>
                        <span className="text-sm flex-1 leading-relaxed" style={{ color: 'var(--foreground)' }}>{choice.text}</span>
                        {icon && <span>{icon}</span>}
                      </div>
                    </button>
                    <AnimatePresence>
                      {showResult && chosen && (
                        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                          <div className="mt-1.5 px-4 py-3 rounded-xl text-sm leading-relaxed"
                            style={{
                              background: isCorrect ? 'rgba(16,185,129,0.06)' : 'rgba(239,68,68,0.06)',
                              border: `1px solid ${isCorrect ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)'}`,
                              color: 'var(--foreground)',
                            }}>
                            <div className="flex items-center gap-1.5 mb-1 text-xs font-semibold"
                              style={{ color: isCorrect ? '#10b981' : '#ef4444' }}>
                              {isCorrect ? <CheckCircle size={12} /> : <XCircle size={12} />}
                              {isCorrect ? `答对了！+${choice.points}积分` : '答错了'}
                            </div>
                            {choice.feedback}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Next */}
      <div className="flex-shrink-0 px-4 md:px-6 py-4" style={{ borderTop: '1px solid var(--border)', background: 'var(--sidebar)' }}>
        <button onClick={next} disabled={!play.showFeedback}
          className="w-full py-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all"
          style={{
            background: play.showFeedback ? 'var(--primary)' : 'var(--muted)',
            color: play.showFeedback ? '#fff' : 'var(--muted-foreground)',
          }}>
          {isLast ? <><Trophy size={14} /> 查看结果</> : <>下一步 <ChevronRight size={14} /></>}
        </button>
      </div>
    </div>
  );
}

export default function Scenarios() {
  const { state, refreshProfile } = useAppStore();
  const [activeScenario, setActiveScenario] = useState<Scenario | null>(null);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);

  useEffect(() => {
    fetchScenarios().then(data => setScenarios(data));
  }, []);

  async function handleStart(scenario: Scenario) {
    try {
      await api.post(endpoints.interaction.scenarioStart(scenario.id));
    } catch {
      // 离线兜底
    }
    setActiveScenario(scenario);
  }

  async function handleComplete(points: number) {
    if (activeScenario && state.userId) {
      try {
        await api.post(endpoints.interaction.scenarioComplete(state.userId), {
          scenario_id: activeScenario.id,
          points,
        });
        await refreshProfile();
      } catch {
        // 离线兜底
      }
    }
  }

  if (activeScenario) {
    return (
      <div className="h-full" style={{ background: 'var(--background)' }}>
        <ScenarioPlayer scenario={activeScenario} onComplete={handleComplete} onExit={() => setActiveScenario(null)} />
      </div>
    );
  }

  const totalPool = scenarios.reduce((s, sc) => s + sc.totalPoints, 0);

  return (
    <div className="h-full overflow-y-auto" style={{ background: 'var(--background)' }}>
      {/* Header */}
      <div className="px-4 sm:px-6 md:px-8 pt-5 md:pt-7 pb-5" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center gap-2 mb-1.5">
            <Gamepad2 size={20} style={{ color: 'var(--primary)' }} />
            <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--foreground)' }}>反诈情景闯关</h1>
          </div>
          <p className="text-xs opacity-50 mb-5" style={{ color: 'var(--muted-foreground)' }}>通过真实骗局情景模拟，练习识别和应对诈骗的实战能力</p>
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: '已完成', value: `${state.completedScenarios.length}/${scenarios.length}`, color: 'var(--primary)' },
              { label: '闯关积分', value: state.points.toString(), color: 'var(--accent)' },
              { label: '总积分池', value: totalPool.toString(), color: '#10b981' },
            ].map(stat => (
              <div key={stat.label} className="rounded-2xl p-4 text-center transition-all hover:-translate-y-0.5 hover:shadow-md"
                style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
                <div className="text-xl font-extrabold" style={{ color: stat.color }}>{stat.value}</div>
                <div className="text-[11px] opacity-50 mt-0.5" style={{ color: 'var(--muted-foreground)' }}>{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Cards */}
      <div className="px-4 sm:px-6 md:px-8 py-5 md:py-6">
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {scenarios.map((scenario, i) => (
              <motion.div key={scenario.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}>
                <ScenarioCard
                  scenario={scenario}
                  completed={state.completedScenarios.includes(scenario.id)}
                  onStart={() => handleStart(scenario)}
                />
              </motion.div>
            ))}
          </div>
          {state.completedScenarios.length === scenarios.length && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="mt-5 rounded-2xl p-5 text-center"
              style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.2)' }}>
              <div className="text-3xl mb-2">🏆</div>
              <div className="font-bold text-sm mb-1" style={{ color: '#f59e0b' }}>全部通关！</div>
              <div className="text-xs opacity-60" style={{ color: 'var(--muted-foreground)' }}>
                你已掌握所有情景中的反诈技能
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}
