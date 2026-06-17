"""种子数据 - 初始化数据库"""
import hashlib
import json
import random
from datetime import datetime, timezone, timedelta
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from passlib.hash import bcrypt
from database import async_session
from models.user import User, Badge, PointsRecord, gen_id
from models.knowledge import FraudType, FraudCase, Scenario, ScenarioStep, ScenarioChoice, RiskRule, KnowledgeArticle
from models.management import SystemSetting, DictItem, Activity, OperationLog
from models.interaction import Blacklist, ChatSession, ChatMessage
from models.ai import ModelConfig, PromptTemplate, ModelCallLog, SelfLearnTask, SelfLearnReview, SelfLearnMaterial
from models.notification import Notification
from models.shop import Prize
from models.user import Campus, CampusMember

now = lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


async def _seed_operation_logs(db: AsyncSession, admin):
    """为管理员生成操作日志种子数据"""
    import random
    base_time = datetime.now(timezone.utc)
    
    actions_map = [
        ("登录系统", "管理后台", "管理员登录管理后台"),
        ("查看用户", "用户管理", "查看了用户列表"),
        ("编辑案例", "诈骗案例库", "编辑了诈骗案例信息"),
        ("删除记录", "用户管理", "删除了异常用户记录"),
        ("审核举报", "举报管理", "审核处理了用户举报"),
        ("发布公告", "系统管理", "发布了新的系统公告"),
        ("修改设置", "系统设置", "修改了系统配置参数"),
        ("导出数据", "数据管理", "导出了统计数据报表"),
        ("添加黑名单", "黑名单管理", "添加了新的黑名单条目"),
        ("处理风险检测", "风险规则", "处理并调整了风险检测规则"),
        ("创建活动", "活动管理", "创建了新的运营活动"),
        ("编辑字典", "数据字典", "更新了数据字典项"),
        ("管理勋章", "勋章管理", "调整了用户勋章配置"),
        ("查看统计", "数据看板", "查看了平台数据统计"),
        ("配置AI模型", "AI模型配置", "调整了AI模型参数"),
        ("处理兑换", "积分商城", "处理了用户积分兑换申请"),
    ]
    
    ips = ["192.168.1.100", "192.168.1.101", "10.0.0.50", "10.0.0.51", "127.0.0.1"]
    
    for i in range(40):
        days_ago = random.randint(0, 30)
        hours_ago = random.randint(0, 23)
        mins_ago = random.randint(0, 59)
        log_time = base_time - timedelta(days=days_ago, hours=hours_ago, minutes=mins_ago)
        
        action, target, detail_base = random.choice(actions_map)
        detail = f"{detail_base}（{log_time.strftime('%m月%d日 %H:%M')}）"
        
        db.add(OperationLog(
            id=gen_id(),
            operator_id=admin.id,
            operator_name=admin.nickname,
            action=action,
            target=target,
            detail=detail,
            ip=random.choice(ips),
            created_at=log_time.strftime("%Y-%m-%d %H:%M:%S"),
        ))


async def _seed_self_learn_data(db: AsyncSession):
    """初始化自我学习种子数据：任务 + 审核记录 + 素材库，数据统计一致。"""
    # 先创建一个参考模型配置（无真实 API Key，仅作参考）
    ref_model_id = "model_seed_ref"
    existing_model = await db.execute(select(ModelConfig).where(ModelConfig.id == ref_model_id))
    if not existing_model.scalar_one_or_none():
        db.add(ModelConfig(
            id=ref_model_id, name="反诈学习参考模型", provider="openai",
            model_name="gpt-4o-mini", api_endpoint="https://api.openai.com/v1/chat/completions",
            api_key="", status="disconnected", is_default=0,
            supports_vision=0, supports_audio=0,
            applicable_scenarios=json.dumps(["反诈劝阻", "知识问答"]),
            created_at=now(), updated_at=now(),
        ))
        await db.flush()

    # ---- 任务 1：诈骗案例扩展学习 ----
    slt1_id = "slt_init_01"
    task1_reviewed = 8
    task1_approved = 6
    task1_rejected = 2
    task1_generated = task1_reviewed

    db.add(SelfLearnTask(
        id=slt1_id, name="诈骗案例扩展学习", model_id=ref_model_id,
        model_name="反诈学习参考模型",
        source_types=json.dumps(["fraud_case"], ensure_ascii=False),
        source_filter="high", generation_count=30,
        temperature=0.8, top_p=0.92, status="completed", enabled=1, version="v2.1",
        total_generated=task1_generated, total_reviewed=task1_reviewed,
        total_approved=task1_approved, total_rejected=task1_rejected,
        created_at=now(), started_at=now(), completed_at=now(),
    ))
    await db.flush()

    # ---- 任务 2：反诈话术/规则生成 ----
    slt2_id = "slt_init_02"
    task2_reviewed = 6
    task2_approved = 4
    task2_rejected = 2
    task2_generated = task2_reviewed

    db.add(SelfLearnTask(
        id=slt2_id, name="反诈话术与规则生成", model_id=ref_model_id,
        model_name="反诈学习参考模型",
        source_types=json.dumps(["script", "risk_rule"], ensure_ascii=False),
        source_filter="active", generation_count=20,
        temperature=0.7, top_p=0.9, status="running", enabled=1, version="v1.5",
        total_generated=task2_generated, total_reviewed=task2_reviewed,
        total_approved=task2_approved, total_rejected=task2_rejected,
        created_at=now(), started_at=now(),
    ))
    await db.flush()

    # ---- 任务 3：知识条目生成（待启动） ----
    slt3_id = "slt_init_03"
    db.add(SelfLearnTask(
        id=slt3_id, name="反诈知识库扩充", model_id=ref_model_id,
        model_name="反诈学习参考模型",
        source_types=json.dumps(["knowledge"], ensure_ascii=False),
        source_filter="high", generation_count=20,
        temperature=0.6, top_p=0.85, status="idle", enabled=1, version="v1.0",
        total_generated=0, total_reviewed=0,
        total_approved=0, total_rejected=0,
        created_at=now(),
    ))
    await db.flush()

    # ---- 多样化审核记录 ----
    _reviews_seed = [
        # task1 - fraud_case (6 approved, 2 pending)
        {
            "task_id": slt1_id, "task_name": "诈骗案例扩展学习", "version": "v2.1",
            "type": "fraud_case", "status": "approved",
            "source_ids": json.dumps(["brushing"]),
            "source_names": json.dumps(["刷单返利诈骗"], ensure_ascii=False),
            "original": json.dumps([{"name": "刷单返利诈骗", "riskLevel": "high"}], ensure_ascii=False),
            "generated": json.dumps({
                "name": "虚拟货币刷单诈骗", "shortName": "虚拟货币刷单",
                "description": "以刷单返利为名诱导受害者购买虚拟货币，利用区块链匿名性实施诈骗的新型变种。",
                "characteristics": ["要求购买USDT等虚拟货币充值", "返利以虚拟货币形式发放", "利用去中心化特性逃避追踪"],
                "typicalScript": ['"先买100 USDT充值到平台"', '"返利直接打到你的钱包地址"'],
                "redFlags": ["要求购买虚拟货币", "返利不通过银行转账", "平台钱包地址频繁更换"],
                "keywords": ["虚拟货币", "USDT", "刷单", "区块链返利"],
                "riskLevel": "critical", "emoji": "🪙",
            }, ensure_ascii=False),
            "ai_score": 85, "ai_eval": "生成案例结构完整，描述真实可信，与原样本差异明显。",
            "risk": "low", "risk_reason": "生成内容与原样本差异大，引入了虚拟货币新维度",
            "comment": "内容合理，已加入案例库",
        },
        {
            "task_id": slt1_id, "task_name": "诈骗案例扩展学习", "version": "v2.1",
            "type": "fraud_case", "status": "approved",
            "source_ids": json.dumps(["impersonation"]),
            "source_names": json.dumps(["冒充公检法诈骗"], ensure_ascii=False),
            "original": json.dumps([{"name": "冒充公检法诈骗", "riskLevel": "critical"}], ensure_ascii=False),
            "generated": json.dumps({
                "name": "冒充卫健委疫情诈骗", "shortName": "冒充卫健委",
                "description": "冒充卫健委或疾控中心工作人员，以疫情流调、健康码异常为由诱导下载恶意APP并窃取资金。",
                "characteristics": ["谎称健康码/核酸结果异常", "要求下载'流调'APP填写信息", "以疫情管控为由制造紧迫感"],
                "typicalScript": ['"您的核酸检测结果异常，请配合下载APP复核"', '"如不配合将赋红码处理"'],
                "redFlags": ["陌生来电自称卫健委/疾控中心", "要求下载非官方应用商店APP", "要求提供银行卡信息"],
                "keywords": ["卫健委", "疫情", "健康码", "核酸检测", "流调"],
                "riskLevel": "high", "emoji": "🦠",
            }, ensure_ascii=False),
            "ai_score": 88, "ai_eval": "案例紧跟时事，描述具体可信，防范建议实用。",
            "risk": "low", "risk_reason": "与冒充公检法有结构关联但场景完全不同",
            "comment": "内容合理，已加入案例库",
        },
        {
            "task_id": slt1_id, "task_name": "诈骗案例扩展学习", "version": "v2.1",
            "type": "fraud_case", "status": "approved",
            "source_ids": json.dumps(["telecom"]),
            "source_names": json.dumps(["电信诈骗"], ensure_ascii=False),
            "original": json.dumps([{"name": "电信诈骗", "riskLevel": "high"}], ensure_ascii=False),
            "generated": json.dumps({
                "name": "快递丢失理赔诈骗", "shortName": "快递理赔",
                "description": "冒充快递公司客服，以快递丢失双倍理赔为由，诱导受害者点击钓鱼链接填写银行卡信息。",
                "characteristics": ["准确说出受害者快递单号和购买物品", "以双倍理赔为诱饵", "发送钓鱼链接要求填写银行卡"],
                "typicalScript": ['"您的快递在运输途中丢失，我们将双倍理赔"', '"请点击链接填写退款信息"'],
                "redFlags": ["理赔金额远超快递价值", "要求点击陌生链接", "需要提供银行卡CVV码"],
                "keywords": ["快递", "丢失", "理赔", "双倍退款", "钓鱼链接"],
                "riskLevel": "high", "emoji": "📦",
            }, ensure_ascii=False),
            "ai_score": 82, "ai_eval": "场景真实常见，防范建议针对性强。",
            "risk": "low", "risk_reason": "场景独立于原样本电信诈骗",
            "comment": "内容合理，已加入案例库",
        },
        {
            "task_id": slt1_id, "task_name": "诈骗案例扩展学习", "version": "v2.1",
            "type": "fraud_case", "status": "approved",
            "source_ids": json.dumps(["game_trading"]),
            "source_names": json.dumps(["游戏交易诈骗"], ensure_ascii=False),
            "original": json.dumps([{"name": "游戏交易诈骗", "riskLevel": "medium"}], ensure_ascii=False),
            "generated": json.dumps({
                "name": "游戏代练盗号诈骗", "shortName": "代练盗号",
                "description": "以游戏代练、帮上分为名获取受害者账号密码，登录后转移游戏资产并修改绑定信息。",
                "characteristics": ["以低价代练吸引玩家", "要求提供账号密码或扫码登录", "登录后立即修改绑定手机/邮箱"],
                "typicalScript": ['"王者百星代练，只要50元"', '"扫这个二维码登录我帮你打，打完付钱"'],
                "redFlags": ["要求提供账号密码或扫码登录", "价格远低于市场价", "要求关闭设备锁/安全保护"],
                "keywords": ["代练", "上分", "扫码", "账号", "盗号"],
                "riskLevel": "high", "emoji": "🎮",
            }, ensure_ascii=False),
            "ai_score": 80, "ai_eval": "案例覆盖了常见游戏诈骗变种，实用性强。",
            "risk": "low", "risk_reason": "与原样本结构不同，引入了代练场景",
            "comment": "内容合理，已加入案例库",
        },
        {
            "task_id": slt1_id, "task_name": "诈骗案例扩展学习", "version": "v2.1",
            "type": "fraud_case", "status": "approved",
            "source_ids": json.dumps(["campus_loan"]),
            "source_names": json.dumps(["校园贷诈骗"], ensure_ascii=False),
            "original": json.dumps([{"name": "校园贷诈骗", "riskLevel": "high"}], ensure_ascii=False),
            "generated": json.dumps({
                "name": "培训贷诈骗", "shortName": "培训贷",
                "description": "以高薪就业培训为诱饵，诱导学生签订培训合同并办理高息贷款，培训质量低下甚至跑路。",
                "characteristics": ["以IT/设计等热门行业培训为幌子", "承诺包就业、高薪", "培训贷实际为高利贷"],
                "typicalScript": ['"学完包就业，月薪1万起"', '"没钱交学费没关系，可以办分期"'],
                "redFlags": ["承诺包就业高薪", "诱导签署贷款合同", "合同中含有高额违约金条款"],
                "keywords": ["培训", "包就业", "分期", "贷款", "IT培训"],
                "riskLevel": "high", "emoji": "💼",
            }, ensure_ascii=False),
            "ai_score": 83, "ai_eval": "培训贷是近年高发案件类型，案例描述准确。",
            "risk": "low", "risk_reason": "培训贷与校园贷场景不同但受众重合",
            "comment": "内容合理，已加入案例库",
        },
        {
            "task_id": slt1_id, "task_name": "诈骗案例扩展学习", "version": "v2.1",
            "type": "fraud_case", "status": "approved",
            "source_ids": json.dumps(["fake_investment"]),
            "source_names": json.dumps(["虚假投资理财诈骗"], ensure_ascii=False),
            "original": json.dumps([{"name": "虚假投资理财诈骗", "riskLevel": "critical"}], ensure_ascii=False),
            "generated": json.dumps({
                "name": "NFT数字藏品投资诈骗", "shortName": "NFT藏品诈骗",
                "description": "以稀有NFT数字藏品高回报为诱饵，搭建虚假交易平台，人为操控价格后卷款跑路。",
                "characteristics": ["炒作NFT概念制造稀缺感", "社群内托烘托价格", "平台突然关闭无法提现"],
                "typicalScript": ['"这批限量NFT至少翻5倍"', '"群友都赚了，你还在犹豫吗"'],
                "redFlags": ["承诺具体收益倍数", "社群内大量晒单带动FOMO情绪", "平台无法在公开市场验证"],
                "keywords": ["NFT", "数字藏品", "元宇宙", "区块链投资", "限时抢购"],
                "riskLevel": "critical", "emoji": "🎨",
            }, ensure_ascii=False),
            "ai_score": 86, "ai_eval": "覆盖新兴NFT诈骗类型，时效性强。",
            "risk": "low", "risk_reason": "NFT场景与股票期货投资完全不同",
            "comment": "内容合理，已加入案例库",
        },
        # task1 - 2 pending
        {
            "task_id": slt1_id, "task_name": "诈骗案例扩展学习", "version": "v2.1",
            "type": "fraud_case", "status": "pending",
            "source_ids": json.dumps(["romance_scam"]),
            "source_names": json.dumps(["网恋交友诈骗"], ensure_ascii=False),
            "original": json.dumps([{"name": "网恋交友诈骗", "riskLevel": "high"}], ensure_ascii=False),
            "generated": json.dumps({
                "name": "冒充军人婚恋诈骗", "shortName": "冒充军人",
                "description": "冒充现役军人身份，通过社交平台与受害者建立恋爱关系后，以转业安置费冻结等为由实施诈骗。",
                "characteristics": ["展示伪造的军装照和军官证", "以部队管理严格为由拒绝视频", "编造转业安置费被冻结等紧急情况"],
                "typicalScript": ['"我在部队不能随便视频"', '"我的转业安置费被海关扣了需要周转"'],
                "redFlags": ["自称军人但无法视频验证", "频繁更换驻地信息", "要求转账到非本人账户"],
                "keywords": ["军人", "军恋", "转业", "海关扣押", "周转"],
                "riskLevel": "critical", "emoji": "🪖",
            }, ensure_ascii=False),
            "ai_score": 90, "ai_eval": "冒充军人是婚恋诈骗的高危变种，案例描述详实。",
            "risk": "medium", "risk_reason": "与网恋诈骗场景高度相似，仅身份不同",
            "comment": "",
        },
        {
            "task_id": slt1_id, "task_name": "诈骗案例扩展学习", "version": "v2.1",
            "type": "fraud_case", "status": "pending",
            "source_ids": json.dumps(["telecom"]),
            "source_names": json.dumps(["电信诈骗"], ensure_ascii=False),
            "original": json.dumps([{"name": "电信诈骗", "riskLevel": "high"}], ensure_ascii=False),
            "generated": json.dumps({
                "name": "机票退改签诈骗", "shortName": "机票退改签",
                "description": "冒充航空公司客服，以航班取消或延误需退改签为由，引导受害者操作转账或提供验证码。",
                "characteristics": ["精准掌握受害者航班信息", "以天气原因/机械故障为由", "引导操作ATM或手机银行"],
                "typicalScript": ['"您的航班因天气原因取消，请办理退票"', '"需要您验证身份后原路退款"'],
                "redFlags": ["来电显示非航空公司官方号码", "要求操作ATM机或网银", "要求提供短信验证码"],
                "keywords": ["航班", "退票", "延误", "航空公司", "验证码"],
                "riskLevel": "high", "emoji": "✈️",
            }, ensure_ascii=False),
            "ai_score": 87, "ai_eval": "机票退改签诈骗高发且危害大，案例质量好。",
            "risk": "low", "risk_reason": "场景独立，与电信诈骗仅渠道相关",
            "comment": "",
        },
        # task2 - script (2 approved)
        {
            "task_id": slt2_id, "task_name": "反诈话术与规则生成", "version": "v1.5",
            "type": "script", "status": "approved",
            "source_ids": json.dumps(["brushing"]),
            "source_names": json.dumps(["刷单返利诈骗"], ensure_ascii=False),
            "original": json.dumps([{"script": "我是某宝商家，需要刷单提升销量", "fraud_type": "刷单返利诈骗"}], ensure_ascii=False),
            "generated": json.dumps({
                "script": "您好，我们平台正在招测试员，只需要在APP上完成简单操作就能获得佣金，每天稳定收入300-500元。",
                "variants": [
                    "我们平台急招线上兼职，时间自由操作简单，日结300+",
                    "测试电商平台任务流程，每个任务佣金5-20元，不限时间地点"
                ],
                "target_audience": "在校大学生和宝妈群体",
                "response_strategy": "直接表明刷单违法，引导受害者意识到'先垫付'是核心骗术",
            }, ensure_ascii=False),
            "ai_score": 78, "ai_eval": "话术贴近真实诈骗场景，语言自然。",
            "risk": "low", "risk_reason": "与原样本话术风格相似但内容不同",
            "comment": "内容合理，已加入话术库",
        },
        {
            "task_id": slt2_id, "task_name": "反诈话术与规则生成", "version": "v1.5",
            "type": "script", "status": "approved",
            "source_ids": json.dumps(["impersonation"]),
            "source_names": json.dumps(["冒充公检法诈骗"], ensure_ascii=False),
            "original": json.dumps([{"script": "我是市公安局，您的银行卡涉及一起洗钱案件", "fraud_type": "冒充公检法诈骗"}], ensure_ascii=False),
            "generated": json.dumps({
                "script": "你好，我是市中级人民法院的，你名下的一张银行卡涉嫌跨境洗钱，现在需要你配合我们进行资金清查。",
                "variants": [
                    "您好，这里是市公安局经侦支队，您的身份信息被用于开设洗钱账户",
                    "我们是检察院的，你涉及一起重大经济案件，请立即配合调查"
                ],
                "target_audience": "中老年人及法律意识薄弱群体",
                "response_strategy": "明确告知公检法不会电话办案，引导拨打110核实",
            }, ensure_ascii=False),
            "ai_score": 82, "ai_eval": "模仿公检法话术逼真，可用于反诈培训。",
            "risk": "medium", "risk_reason": "话术结构与原样本高度相似",
            "comment": "内容合理，已加入话术库",
        },
        # task2 - risk_rule (2 approved)
        {
            "task_id": slt2_id, "task_name": "反诈话术与规则生成", "version": "v1.5",
            "type": "risk_rule", "status": "approved",
            "source_ids": json.dumps(["risk_rule_1"]),
            "source_names": json.dumps(["转账关键词检测"], ensure_ascii=False),
            "original": json.dumps([{"name": "转账关键词检测", "pattern": "已经转账|已付款|付了钱", "level": "critical"}], ensure_ascii=False),
            "generated": json.dumps({
                "name": "共享屏幕关键词检测",
                "pattern": "共享屏幕|屏幕共享|远程.*协助|投屏|同屏|录屏",
                "level": "critical",
                "fraud_type": "电信诈骗",
                "intent_type": "keyword",
                "message": "高度警惕！对方要求您开启屏幕共享是诈骗的典型特征，切勿同意！",
            }, ensure_ascii=False),
            "ai_score": 88, "ai_eval": "共享屏幕是新型诈骗手法，规则定义准确。",
            "risk": "low", "risk_reason": "关键词与原始规则完全不同",
            "comment": "规则已配置并生效",
        },
        {
            "task_id": slt2_id, "task_name": "反诈话术与规则生成", "version": "v1.5",
            "type": "risk_rule", "status": "approved",
            "source_ids": json.dumps(["risk_rule_2"]),
            "source_names": json.dumps(["安全账户话术"], ensure_ascii=False),
            "original": json.dumps([{"name": "安全账户话术", "pattern": "安全账户|配合调查|涉嫌洗钱", "level": "critical"}], ensure_ascii=False),
            "generated": json.dumps({
                "name": "虚假通缉令/逮捕令检测",
                "pattern": "通缉令|逮捕令|拘留证|冻结令|刑事.*拘捕|刑事.*逮捕|检察院.*批准",
                "level": "critical",
                "fraud_type": "冒充公检法",
                "intent_type": "context",
                "message": "公安机关不会通过网络发送通缉令/逮捕令！这是冒充公检法诈骗的典型手法。",
            }, ensure_ascii=False),
            "ai_score": 90, "ai_eval": "覆盖冒充公检法诈骗的核心特征，规则质量高。",
            "risk": "low", "risk_reason": "关键词组合与原规则完全不重叠",
            "comment": "规则已配置并生效",
        },
        # task2 - 2 pending (script + risk_rule)
        {
            "task_id": slt2_id, "task_name": "反诈话术与规则生成", "version": "v1.5",
            "type": "script", "status": "pending",
            "source_ids": json.dumps(["fake_investment"]),
            "source_names": json.dumps(["虚假投资理财诈骗"], ensure_ascii=False),
            "original": json.dumps([{"script": "我有内部炒股/期货消息", "fraud_type": "虚假投资理财诈骗"}], ensure_ascii=False),
            "generated": json.dumps({
                "script": "老师，我在这个平台已经赚了50万了，你要不要也试试？我把邀请链接发你，新人首投还有红包。",
                "variants": [
                    "跟着我操作，每个月至少20%的收益，比放银行强多了",
                    "这个项目只有内部人员才知道，名额有限，先到先得"
                ],
                "target_audience": "有闲置资金但投资知识薄弱的中青年",
                "response_strategy": "强调任何承诺具体收益的投资都是骗局，引导通过正规渠道投资",
            }, ensure_ascii=False),
            "ai_score": 75, "ai_eval": "话术自然，利用了社交信任和收益焦虑。",
            "risk": "low", "risk_reason": "话术内容独立创作",
            "comment": "",
        },
        {
            "task_id": slt2_id, "task_name": "反诈话术与规则生成", "version": "v1.5",
            "type": "risk_rule", "status": "pending",
            "source_ids": json.dumps(["risk_rule_3"]),
            "source_names": json.dumps(["充值垫付检测"], ensure_ascii=False),
            "original": json.dumps([{"name": "充值垫付检测", "pattern": "充值.*返|垫付.*退回", "level": "high"}], ensure_ascii=False),
            "generated": json.dumps({
                "name": "任务连单/升级单检测",
                "pattern": "连单|三联单|升级.*任务|任务.*升级|补.*任务|任务.*未完成",
                "level": "high",
                "fraud_type": "刷单返利",
                "intent_type": "keyword",
                "message": "以'连单''任务升级'为由要求持续充值，是刷单诈骗的典型特征！请立即停止。",
            }, ensure_ascii=False),
            "ai_score": 84, "ai_eval": "精准命中刷单诈骗的升级套路话术。",
            "risk": "low", "risk_reason": "关键词与原规则互补但不重叠",
            "comment": "",
        },
    ]

    for item in _reviews_seed:
        review_id = gen_id()
        is_approved = item["status"] == "approved"
        db.add(SelfLearnReview(
            id=review_id, task_id=item["task_id"], task_name=item["task_name"],
            version=item["version"], source_ids=item["source_ids"],
            source_names=item["source_names"],
            generated_type=item["type"], generated_data=item["generated"],
            original_data=item["original"],
            ai_score=item["ai_score"], ai_evaluation=item["ai_eval"],
            contamination_risk=item["risk"], risk_reason=item["risk_reason"],
            status=item["status"],
            reviewed_by="管理员" if is_approved else "",
            reviewed_at=now() if is_approved else "",
            review_comment=item.get("comment", ""),
            created_at=now(),
        ))
        if is_approved:
            await db.flush()
            gen_str = item["generated"] if isinstance(item["generated"], str) else json.dumps(item["generated"], ensure_ascii=False)
            fingerprint = hashlib.md5(gen_str.encode()).hexdigest()[:12]
            merged_to = {
                "fraud_case": "fraud_case_library",
                "script": "knowledge_base",
                "risk_rule": "risk_rule_engine",
                "knowledge": "knowledge_base",
            }.get(item["type"], "knowledge_base")
            db.add(SelfLearnMaterial(
                id=gen_id(), review_item_id=review_id,
                version=item["version"], type=item["type"],
                content=gen_str, source_task_id=item["task_id"],
                source_task_name=item["task_name"],
                source_version=item["version"],
                merged_to=merged_to, merged_at=now(), merged_by="管理员",
                is_active=1, fingerprint=fingerprint,
            ))

    await db.flush()
    print("[seed] 自我学习种子数据已创建（3个任务、14条审核、10条素材）")


async def _seed_ai_engine_data(db: AsyncSession):
    """初始化 AI 引擎状态相关种子数据：ModelConfig / PromptTemplate / ModelCallLog / ChatSession / KnowledgeArticle。
    幂等：按表检查，缺失则补充。"""
    base_time = datetime.now(timezone.utc)
    today_str = base_time.strftime("%Y-%m-%d")

    # 检查各表是否已有数据
    has_today_calls = ((await db.execute(
        select(func.count()).select_from(ModelCallLog).where(ModelCallLog.created_at.like(f"{today_str}%"))
    )).scalar() or 0) >= 10  # 至少10条今日记录才算有数据
    has_sessions = ((await db.execute(
        select(func.count()).select_from(ChatSession).where(ChatSession.ended_at == "")
    )).scalar() or 0) > 0
    has_articles = ((await db.execute(
        select(func.count()).select_from(KnowledgeArticle).where(KnowledgeArticle.status == "published")
    )).scalar() or 0) > 0
    has_prompts = ((await db.execute(
        select(func.count()).select_from(PromptTemplate)
    )).scalar() or 0) > 0

    if has_today_calls and has_sessions and has_articles and has_prompts:
        print(f"[seed] AI 引擎数据已完整，跳过")
        return

    print("[seed] 正在补充 AI 引擎种子数据...")

    # ============ 1. 模型配置：确保有在线模型 ============
    ref_model = (await db.execute(select(ModelConfig).where(ModelConfig.id == "model_seed_ref"))).scalar_one_or_none()
    if ref_model:
        ref_model.status = "connected"
        ref_model.response_time = 350
        ref_model.is_default = 1
        ref_model.api_key = "sk-seed-demo-****"
    
    # 添加更多模型
    extra_models = [
        ("model_qwen", "通义千问 Turbo", "qwen", "qwen-turbo", "connected", 280, 120, 1),
        ("model_glm", "智谱 GLM-4", "glm", "glm-4", "connected", 420, 95, 1),
        ("model_deepseek", "DeepSeek V3", "deepseek", "deepseek-chat", "connected", 310, 100, 1),
        ("model_hunyuan", "腾讯混元", "hunyuan", "hunyuan-lite", "disconnected", 0, 80, 0),
    ]
    for mid, mname, mprovider, mmodel, mstatus, mresp, mweight, mauto in extra_models:
        existing = (await db.execute(select(ModelConfig).where(ModelConfig.id == mid))).scalar_one_or_none()
        if not existing:
            db.add(ModelConfig(
                id=mid, name=mname, provider=mprovider, model_name=mmodel,
                api_endpoint="https://api.example.com/v1/chat/completions",
                api_key="sk-seed-demo-****", status=mstatus, is_default=0,
                supports_vision=1 if mprovider in ("qwen", "glm") else 0,
                supports_audio=1 if mprovider == "hunyuan" else 0,
                applicable_scenarios=json.dumps(["反诈劝阻", "知识问答", "风险研判"]),
                created_at=now(), updated_at=now(),
                response_time=mresp, weight=mweight, auto_adjust=mauto,
            ))
    await db.flush()

    # ============ 2. Prompt 模板 ============
    if not has_prompts:
        prompt_templates = [
            ("pt_anti_fraud", "反诈劝阻话术", "反诈劝阻",
             "你是一个专业、温暖、坚决的反诈劝阻助手。你的任务是识别对话中的诈骗特征，用亲切但坚定的语气劝阻用户。",
             0.6, 2048),
            ("pt_knowledge", "知识问答模板", "知识问答",
             "你是一个反诈知识专家，用通俗易懂的语言向用户解释各类诈骗手法和防范方法。回答要结构化、有案例、可操作。",
             0.5, 3072),
            ("pt_risk", "风险研判模板", "风险研判",
             "你是一个反诈风险研判专家，分析用户输入内容判断是否存在诈骗风险，给出风险等级和建议。",
             0.3, 1024),
            ("pt_scenario", "情景模拟模板", "情景模拟",
             "你是一个情景模拟主持人，带领用户进入模拟的诈骗场景，通过互动帮助用户学习识别诈骗。",
             0.8, 2048),
            ("pt_report", "举报处理模板", "举报处理",
             "你是一个举报审核助手，分析举报内容判定其严重程度和处理优先级。",
             0.3, 512),
            ("pt_sentiment", "情感分析模板", "情感分析",
             "你是一个情感分析专家，识别用户当前的情绪状态并提供相应的安抚或鼓励建议。",
             0.4, 1024),
        ]
        for pt_id, pt_name, pt_scenario, pt_prompt, pt_temp, pt_tokens in prompt_templates:
            existing = (await db.execute(select(PromptTemplate).where(PromptTemplate.id == pt_id))).scalar_one_or_none()
            if not existing:
                db.add(PromptTemplate(
                    id=pt_id, name=pt_name, scenario=pt_scenario, description=pt_scenario,
                    system_prompt=pt_prompt, temperature=pt_temp, max_tokens=pt_tokens,
                    status="active", use_count=0, created_at=now(), updated_at=now(),
                ))
        await db.flush()

    # ============ 3. ModelCallLog：今日 + 本月历史记录 ============
    if not has_today_calls:
        model_ids = ["model_seed_ref", "model_qwen", "model_glm", "model_deepseek"]
        model_names = ["GPT-4o-mini", "Qwen-Turbo", "GLM-4", "DeepSeek-V3"]
        pt_ids = ["pt_anti_fraud", "pt_knowledge", "pt_risk", "pt_scenario", "pt_report", "pt_sentiment"]
        scenarios = ["反诈劝阻", "知识问答", "风险研判", "情景模拟", "举报处理", "情感分析"]

        # -- 今日记录 (June 15, 0:00 - 当前) --
        today_hour = base_time.hour
        today_minute = base_time.minute
        total_minutes_today = today_hour * 60 + today_minute
        call_count_today = max(60, total_minutes_today * 2)  # 约每分钟2条

        for i in range(call_count_today):
            mins_ago = random.randint(0, max(1, total_minutes_today))
            call_time = base_time - timedelta(minutes=mins_ago)
            m_idx = random.choices([0, 1, 2, 3], weights=[40, 30, 20, 10])[0]
            pt_idx = random.choices([0, 1, 2, 3, 4, 5], weights=[40, 25, 15, 10, 5, 5])[0]

            # 响应时间：正态分布偏向 ~350ms，少量超时
            base_latency = random.gauss(350, 150)
            resp_time = max(80, min(2500, int(base_latency)))

            # Token 用量
            tokens = random.randint(80, 2500)

            # 成功率 ~94%
            success = 1 if random.random() < 0.94 else 0
            err_msg = ""
            if not success:
                err_msg = random.choice(["timeout", "rate_limit_exceeded", "model_overloaded", ""])

            # 输入/输出预览
            input_texts = [
                "我收到一条短信让我点击链接领取奖品", "有人加我微信说要带我投资赚钱",
                "接到电话说我快递丢失要赔我钱", "朋友推荐了一个刷单平台",
                "请问刷单返利是什么", "如何识别冒充公检法诈骗",
                "分析这段对话的风险", "帮我模拟一个投资诈骗场景",
                "举报：有人冒充客服诈骗", ""
            ]
            output_texts = [
                "这是典型的诈骗手法！请勿点击陌生链接，任何要求先付款的'兼职'都是骗局。",
                "高度警惕！对方可能在实施'杀猪盘'诈骗，不要向陌生人转账。",
                "快递理赔诈骗高发！请通过官方渠道核实，不要提供银行卡信息。",
                "刷单行为违法且99%是诈骗，前期小额返利只为骗取信任。",
                "刷单返利诈骗是最常见的网络诈骗类型，骗子以高额佣金为诱饵...",
                "冒充公检法的核心特征是：1)电话办案 2)要求保密 3)转账到'安全账户'...",
                "该对话涉及'安全账户'关键词，风险等级：极高危。建议立即劝阻。",
                "场景开始：你收到一条来自'投资导师'的私信...",
                "举报已收到，内容涉及冒充客服诈骗，已自动加入审核队列。",
                ""
            ]
            inp = random.choice(input_texts)
            out = random.choice(output_texts)

            db.add(ModelCallLog(
                id=gen_id(),
                model_id=model_ids[m_idx], model_name=model_names[m_idx],
                prompt_template_id=pt_ids[pt_idx], scenario=scenarios[pt_idx],
                input_preview=inp[:300], output_preview=out[:300],
                tokens_used=tokens, response_time=resp_time,
                success=success, error_message=err_msg,
                created_at=call_time.strftime("%Y-%m-%d %H:%M:%S"),
            ))

        # -- 本月历史记录 (June 1-14) --
        for day in range(1, 15):
            day_calls = random.randint(40, 80)  # 每天 40-80 条
            for _ in range(day_calls):
                hour = random.randint(0, 23)
                minute = random.randint(0, 59)
                second = random.randint(0, 59)
                call_time = base_time.replace(day=day, hour=hour, minute=minute, second=second)
                m_idx = random.choices([0, 1, 2, 3], weights=[40, 30, 20, 10])[0]
                pt_idx = random.choices([0, 1, 2, 3, 4, 5], weights=[40, 25, 15, 10, 5, 5])[0]
                base_latency = random.gauss(380, 160)
                resp_time = max(80, min(3000, int(base_latency)))
                tokens = random.randint(60, 2400)
                success = 1 if random.random() < 0.93 else 0
                err_msg = "" if success else random.choice(["timeout", "rate_limit_exceeded", ""])
                inp = random.choice(input_texts)
                out = random.choice(output_texts)

                db.add(ModelCallLog(
                    id=gen_id(),
                    model_id=model_ids[m_idx], model_name=model_names[m_idx],
                    prompt_template_id=pt_ids[pt_idx], scenario=scenarios[pt_idx],
                    input_preview=inp[:300], output_preview=out[:300],
                    tokens_used=tokens, response_time=resp_time,
                    success=success, error_message=err_msg,
                    created_at=call_time.strftime("%Y-%m-%d %H:%M:%S"),
                ))
        await db.flush()

    # ============ 4. ChatSession + ChatMessage ============
    if not has_sessions:
        admin_user = (await db.execute(select(User).where(User.username == "admin"))).scalar_one_or_none()
        test_user = (await db.execute(select(User).where(User.username == "test"))).scalar_one_or_none()

        active_sessions_data = [
            # (user, risk_level, message_count, last_message_preview, started_hours_ago)
            (admin_user, "low", 8, "好的，我明白了，以后遇到这种链接我不会点了", 0.2),
            (admin_user, "medium", 12, "对方让我下载一个APP投资...", 0.5),
            (test_user, "low", 5, "谢谢提醒，我会注意的", 0.3),
            (test_user, "high", 15, "他说他是公安局的，要我转账到安全账户", 1.0),
            (test_user, "none", 3, "你好", 0.1),
            (admin_user, "low", 6, "请问校园贷有哪些特征", 0.8),
            (test_user, "medium", 10, "我朋友被骗了3万块刷单", 1.5),
            (admin_user, "none", 4, "帮我查一下最近的诈骗案例", 0.4),
            (test_user, "low", 7, "这个短信是不是诈骗", 1.2),
            (admin_user, "medium", 9, "网恋对象一直找我要钱", 2.0),
            (test_user, "high", 14, "有人冒充卫健委让我下载APP", 0.6),
            (admin_user, "low", 5, "NFT投资靠谱吗", 1.8),
        ]

        for user, risk, msg_count, last_msg, hours_ago in active_sessions_data:
            started = base_time - timedelta(hours=hours_ago)
            session = ChatSession(
                id=gen_id(),
                user_id=user.id,
                started_at=started.strftime("%Y-%m-%d %H:%M:%S"),
                ended_at="",
                risk_level=risk,
                message_count=msg_count,
                last_message=last_msg[:200],
                status="active",
            )
            db.add(session)
            await db.flush()

            # 为每个活跃会话生成消息
            user_msgs = [
                "你好，我有个问题想咨询", "最近收到很多奇怪的短信", "有人加我微信说可以赚钱",
                "这个链接安全吗", "我该怎么做", "谢谢你的建议", "好的我明白了",
                "那这种情况怎么处理", "他说明天还要联系我", "我不敢告诉家里人",
            ]
            bot_msgs = [
                "你好！我是反诈助手，有什么可以帮你的？", "请详细描述一下短信内容",
                "高度警惕！这很可能是诈骗", "请勿点击任何陌生链接",
                "遇到这种情况请先核实对方身份", "建议您拨打96110反诈热线咨询",
                "不客气，保护您的财产安全是我们的责任", "建议您立即拉黑并举报该账号",
                "不要慌张，我们可以一起分析", "建议和家人商量，不要独自做决定",
            ]

            for j in range(msg_count):
                is_user = j % 2 == 0  # 交替 user/bot
                role = "user" if is_user else "bot"
                rl = risk if is_user else "none"
                msg_time = started + timedelta(minutes=j * random.randint(1, 5))
                text = random.choice(user_msgs if is_user else bot_msgs)

                detected = ""
                if not is_user and risk in ("medium", "high"):
                    detected = random.choice(["impersonation", "fake_investment", "brushing", "campus_loan"])

                db.add(ChatMessage(
                    id=gen_id(),
                    session_id=session.id,
                    role=role,
                    type="text",
                    text=text,
                    risk_level=rl,
                    detected_fraud_type=detected,
                    created_at=msg_time.strftime("%Y-%m-%d %H:%M:%S"),
                ))

        # 已结束的会话
        ended_sessions = [
            (admin_user, "low", 20, "low", 2.5),
            (test_user, "high", 25, "high", 3.0),
            (test_user, "medium", 16, "medium", 4.0),
        ]
        for user, last_risk, msg_count, final_risk, hours_ago in ended_sessions:
            started = base_time - timedelta(hours=hours_ago + 1)
            ended = base_time - timedelta(hours=hours_ago)
            session = ChatSession(
                id=gen_id(),
                user_id=user.id,
                started_at=started.strftime("%Y-%m-%d %H:%M:%S"),
                ended_at=ended.strftime("%Y-%m-%d %H:%M:%S"),
                risk_level=final_risk,
                message_count=msg_count,
                last_message="感谢你的帮助，我已经报警了",
                status="ended",
            )
            db.add(session)
            await db.flush()

            for j in range(msg_count):
                is_user = j % 2 == 0
                role = "user" if is_user else "bot"
                msg_time = started + timedelta(minutes=j * random.randint(1, 4))
                text = random.choice(user_msgs if is_user else bot_msgs)
                db.add(ChatMessage(
                    id=gen_id(),
                    session_id=session.id,
                    role=role,
                    type="text",
                    text=text,
                    risk_level=final_risk if is_user else "none",
                    created_at=msg_time.strftime("%Y-%m-%d %H:%M:%S"),
                ))
        await db.flush()


    # ============ 5. KnowledgeArticle ============
    if not has_articles:
        articles = [
            ("如何识别刷单返利诈骗", "brushing", "prevention",
             "刷单返利是当前最高发的电信网络诈骗类型之一。诈骗分子通常以招聘兼职刷单员为名，通过社交平台发布广告...\n\n## 常见套路\n1. 小额返利建立信任\n2. 逐步加大任务金额\n3. 以'连单''系统故障'为由拒绝返款\n\n## 如何防范\n- 任何要求先垫付资金的兼职都是诈骗\n- 不要相信'轻松日入百元'的宣传\n- 遇到可疑情况立即拨打96110",
             base_time - timedelta(hours=2)),
            ("冒充公检法诈骗全解析", "impersonation", "prevention",
             "冒充公检法诈骗是危害最大的诈骗类型之一，骗子利用受害者对司法机关的敬畏和恐慌心理实施诈骗...\n\n## 关键特征\n1. 自称公安/检察院/法院工作人员\n2. 声称受害者涉及洗钱等重大案件\n3. 要求转账到'安全账户'\n\n## 防范要点\n公检法机关绝不会通过电话办案，更不会要求转账。",
             base_time - timedelta(days=1)),
            ("大学生如何防范校园贷陷阱", "campus_loan", "tips",
             "校园贷专门针对在校大学生，以'无抵押、低利息、秒放款'为诱饵...\n\n## 警示信号\n- 宣传'无需征信''学生专属'\n- 合同中隐藏高利率条款\n- 以贷还贷形成债务螺旋\n\n## 正确做法\n有资金需求应优先联系家人或学校的资助中心。",
             base_time - timedelta(days=2)),
            ("网络交友防骗指南", "romance_scam", "tips",
             "网恋交友诈骗（俗称'杀猪盘'）通过长期情感投入骗取受害者信任后实施诈骗...\n\n## 识别要点\n1. 主动搭讪，展示'成功人设'\n2. 快速表白，回避视频见面\n3. 引导投资或借钱\n\n## 防范建议\n网络交友要核实对方身份，不向陌生人转账。",
             base_time - timedelta(hours=6)),
            ("《反电信网络诈骗法》要点解读", "telecom", "law",
             "《中华人民共和国反电信网络诈骗法》于2022年12月1日正式施行，为反诈工作提供了强有力的法律武器...\n\n## 主要内容\n- 明确电信、金融、互联网等行业的主体责任\n- 建立预警劝阻、紧急止付等制度\n- 加大惩处力度",
             base_time - timedelta(days=3)),
            ("虚假投资理财诈骗案例警示", "fake_investment", "case",
             "2025年，某市居民王先生通过社交软件认识了一位自称'金融分析师'的网友...\n\n## 案件经过\n对方以'内部消息'为名诱导王先生下载虚假投资APP，前期小额盈利后诱导其投入78万元...\n\n## 教训\n任何承诺'稳赚不赔'的投资都是骗局。",
             base_time - timedelta(hours=12)),
            ("游戏交易中的常见骗局", "game_trading", "prevention",
             "游戏账号和装备交易是诈骗高发领域，常见手法包括低价诱导、虚假交易平台、账号找回等...\n\n## 常见骗术\n1. 远低于市价的'捡漏'价\n2. 要求私下转账，不走平台担保\n3. 交易后通过申诉找回账号\n\n## 安全交易指南\n只在官方或有信誉的第三方平台交易。",
             base_time - timedelta(days=1, hours=5)),
        ]
        for title, fraud_id, cat, content, upd_time in articles:
            db.add(KnowledgeArticle(
                id=gen_id(),
                title=title, fraud_type_id=fraud_id, content=content,
                category=cat, status="published",
                view_count=random.randint(200, 5000),
                created_at=(upd_time - timedelta(days=random.randint(5, 30))).strftime("%Y-%m-%d %H:%M:%S"),
                updated_at=upd_time.strftime("%Y-%m-%d %H:%M:%S"),
            ))
        await db.flush()

    # ============ 6. 系统设置：AI Token 月度配额 ============
    existing_limit = (await db.execute(
        select(SystemSetting).where(SystemSetting.key == "ai_token_monthly_limit")
    )).scalar_one_or_none()
    if not existing_limit:
        db.add(SystemSetting(
            key="ai_token_monthly_limit", value="5000000",
            description="AI Token 月度使用上限", category="AI配置",
            updated_at=now(),
        ))

    print(f"[seed] AI 引擎数据已就绪")


async def seed_all():
    async with async_session() as db:
        # 检查是否已初始化
        result = await db.execute(select(User).where(User.username == "admin"))
        if result.scalar_one_or_none():
            # 数据库已有数据，但检查是否有缺失的徽章（增量更新）
            from models.user import Badge
            badge_result = await db.execute(select(Badge))
            existing_badge_ids = {b.id for b in badge_result.scalars()}
            missing_badges = [
                ("points_2000", "钻石守护", "💎", "累计获得2000积分", "累计获得2000积分", 9),
                ("streak_30", "全勤标兵", "🎖️", "连续30天登录学习", "连续登录30天", 10),
                ("streak_100", "百日坚持", "🔥", "连续100天登录学习", "连续登录100天", 11),
                ("leaderboard_top10", "反诈之王", "👑", "排行榜进入前10名", "进入积分排行榜前10名", 12),
                ("invite_5", "防诈使者", "🤝", "成功邀请5位好友", "成功邀请5位好友", 13),
                ("invite_20", "反诈传播大使", "📢", "成功邀请20位好友", "成功邀请20位好友", 14),
            ]
            added = 0
            for bid, bname, bemoji, bdesc, bcondition, border in missing_badges:
                if bid not in existing_badge_ids:
                    db.add(Badge(id=bid, name=bname, emoji=bemoji, description=bdesc,
                                 condition_type=bid, condition_value=bcondition, sort_order=border))
                    added += 1
            if added > 0:
                await db.commit()
                print(f"[seed] 增量添加了 {added} 个新徽章")
            # 检查操作日志是否为空，如为空则补充种子日志
            log_result = await db.execute(select(OperationLog).limit(1))
            if not log_result.scalar_one_or_none():
                # 重新查询管理员（原 result 可能在 commit 后已关闭）
                admin_result = await db.execute(select(User).where(User.username == "admin"))
                admin_user = admin_result.scalar_one_or_none()
                await _seed_operation_logs(db, admin_user)
                await db.commit()
                print("[seed] 操作日志已补充")
            else:
                print("[seed] 数据库已有数据，所有徽章已是最新")
            # 增量补充 AI 引擎数据（幂等）
            await _seed_ai_engine_data(db)
            await db.commit()
            return

        print("[seed] 正在初始化数据库...")

        # ============ 管理员 ============
        admin = User(
            username="admin", nickname="管理员", role="super_admin",
            password_hash=bcrypt.hash("admin"), avatar="https://api.dicebear.com/7.x/avataaars/svg?seed=admin",
            status="active", points=1000, level=5, created_at=now(), last_login_at=now(),
        )
        db.add(admin)

        # 测试用户
        test_user = User(
            username="test", nickname="测试用户", role="user",
            password_hash=bcrypt.hash("test123"), avatar="https://api.dicebear.com/7.x/avataaars/svg?seed=test",
            status="active", points=250, level=2, completed_scenarios=json.dumps(["brushing_trap"]),
            reported_items=1, chat_messages_count=5,
            knowledge_viewed=json.dumps(["brushing", "impersonation"]),
            created_at=now(), last_login_at=now(),
        )
        db.add(test_user)

        # ============ 徽章 ============
        badges_data = [
            ("first_chat", "初识守护", "🌱", "首次使用反诈助手", "首次对话", 1),
            ("first_scenario", "勇闯难关", "⚔️", "完成第一个情景模拟", "通过任意一个情景模拟关卡", 2),
            ("all_scenarios", "反诈达人", "🏆", "完成所有情景模拟", "通过全部情景模拟关卡", 3),
            ("first_report", "举报先锋", "🚩", "首次举报可疑内容", "提交一次举报", 4),
            ("knowledge_explorer", "知识探索者", "📚", "浏览5种以上诈骗类型", "浏览5种以上诈骗类型的知识", 5),
            ("points_100", "积分新星", "⭐", "累计获得100积分", "累计获得100积分", 6),
            ("points_500", "反诈卫士", "🛡️", "累计获得500积分", "累计获得500积分", 7),
            ("points_1000", "守护英雄", "🦸", "累计获得1000积分", "累计获得1000积分", 8),
            ("points_2000", "钻石守护", "💎", "累计获得2000积分", "累计获得2000积分", 9),
            ("streak_30", "全勤标兵", "🎖️", "连续30天登录学习", "连续登录30天", 10),
            ("streak_100", "百日坚持", "🔥", "连续100天登录学习", "连续登录100天", 11),
            ("leaderboard_top10", "反诈之王", "👑", "排行榜进入前10名", "进入积分排行榜前10名", 12),
            ("invite_5", "防诈使者", "🤝", "成功邀请5位好友", "成功邀请5位好友", 13),
            ("invite_20", "反诈传播大使", "📢", "成功邀请20位好友", "成功邀请20位好友", 14),
        ]
        for bid, bname, bemoji, bdesc, bcondition, border in badges_data:
            db.add(Badge(id=bid, name=bname, emoji=bemoji, description=bdesc,
                         condition_type=bid, condition_value=bcondition, sort_order=border))

        # ============ 欺诈类型 ============
        fraud_types_data = [
            {
                "id": "brushing", "name": "刷单返利诈骗", "short_name": "刷单", "emoji": "📦",
                "color": "#f59e0b", "risk_level": "high",
                "description": "以高额返利为诱饵，诱骗受害者充值垫付资金进行虚假刷单，随后以各种理由拒绝返款或继续诱导充值，最终卷款跑路。",
                "characteristics": [
                    '以"网络兼职""在家赚钱""轻松日入百元"为噱头',
                    '前期少量返利建立信任，逐步加大金额',
                    '要求完成"任务单""连单"才能提现',
                    '以"系统故障""任务未完成"等借口拒绝返款',
                ],
                "typical_script": [
                    '"我是某宝商家，需要刷单提升销量，任务简单，佣金丰厚"',
                    '"先充值100元，完成任务后返还110元"',
                    '"恭喜完成第一单！为了提现需要完成连单"',
                ],
                "red_flags": ['要求先垫付资金才能接任务', '提现门槛不断提高', '以"连单""刷爆单"要求持续充值'],
                "prevention": ['任何形式的刷单行为本身违法，不要参与', '正规兼职平台不需要垫付本金', '不向陌生人账户转账汇款', '如已受骗立即拨打110报警并保留聊天记录'],
                "legal_reference": "《刑法》第266条：诈骗罪，数额较大者处3年以下有期徒刑",
                "hotline": "96110（反诈专线）",
                "keywords": ["刷单", "返利", "兼职", "网赚", "充值", "连单", "佣金", "垫付"],
                "response_templates": [
                    "您提到了刷单相关内容，这是一个非常危险的诈骗陷阱！刷单本身就是违法行为。",
                    "警惕！'刷单返利'是当前最常见的诈骗手法之一。",
                ],
            },
            {
                "id": "game_trading", "name": "游戏交易诈骗", "short_name": "游戏诈骗", "emoji": "🎮",
                "color": "#8b5cf6", "risk_level": "medium",
                "description": "以低价出售游戏账号、装备为诱饵，通过私下交易、钓鱼链接等手段骗取钱财。",
                "characteristics": ['以远低于市价的价格出售热门游戏账号或装备', '要求私下交易，绕过官方平台保障', '伪造交易截图或虚假订单骗取信任'],
                "typical_script": ['"出xx游戏账号，稀有皮肤，800转让"', '"我们平台买家很多，加我私聊有折扣"'],
                "red_flags": ['价格远低于市场价', '坚持私下交易，拒绝使用官方担保平台', '要求先付款后发货'],
                "prevention": ['只在官方或有信誉的平台交易游戏账号', '交易前充分核实账号真实信息', '不要私下转账，使用平台担保交易'],
                "legal_reference": "《刑法》第266条：诈骗罪，数额2000元以上追究刑事责任",
                "hotline": "96110（反诈专线）",
                "keywords": ["游戏", "账号", "装备", "皮肤", "游戏币", "代练", "道具"],
                "response_templates": ["游戏交易是诈骗的高发领域！", "关于游戏相关交易，请务必使用官方平台。"],
            },
            {
                "id": "impersonation", "name": "冒充公检法诈骗", "short_name": "冒充公检法", "emoji": "⚖️",
                "color": "#ef4444", "risk_level": "critical",
                "description": "冒充公安、检察院、法院工作人员，以受害者涉嫌洗钱等犯罪为由，要求转移资金至'安全账户'配合调查，实施诈骗。",
                "characteristics": ['自称公安、检察院或法院，出示伪造的"证件"', '告知受害者涉嫌犯罪，制造极度恐慌', '以"保密调查"为由要求不能告知家人', '要求将资金转入指定"安全账户"'],
                "typical_script": ['"我是**市公安局，您的银行卡涉及一起洗钱案件"', '"为配合调查，您需要将资金转移到我们的安全账户"', '"此事属于保密调查，不能告诉任何人"'],
                "red_flags": ['电话自称警察/检察官/法官', '要求转账到"安全账户"', '强调保密不允许告知家人', '通过网络发送"通缉令""逮捕令"'],
                "prevention": ['公检法机关绝不会通过电话要求转账', '收到此类电话立即挂断，拨打110核实', '不向任何陌生账户转账'],
                "legal_reference": "《刑法》第266条：诈骗罪，冒充国家机关工作人员从重处罚",
                "hotline": "110（报警）/ 96110（反诈热线）",
                "keywords": ["公安", "警察", "检察院", "法院", "洗钱", "安全账户", "配合调查", "逮捕", "通缉"],
                "response_templates": ["高度警惕！您描述的情况高度符合'冒充公检法'诈骗特征！", "请立即停止任何转账操作！公安机关绝不会通过电话要求您转账。"],
            },
            {
                "id": "fake_investment", "name": "虚假投资理财诈骗", "short_name": "虚假投资", "emoji": "📈",
                "color": "#10b981", "risk_level": "critical",
                "description": "通过虚假投资平台、股票荐股群等，以高收益为诱饵，前期小额盈利建立信任，诱骗受害者大额投资后携款跑路。",
                "characteristics": ['鼓吹"稳赚不赔""内部消息""专家带单"', '前期少量"盈利"可以提现，诱导加大投入', '平台数据为后台操控，盈亏均可虚假显示'],
                "typical_script": ['"我有内部炒股/期货消息"', '"先投资1000元试试，有盈利可以随时提现"', '"您的账户盈利5万，提现需先缴纳20%税费"'],
                "red_flags": ['承诺高收益保本投资', '要求在私人APP或平台操作', '提现时要求缴纳额外费用'],
                "prevention": ['投资必须通过有牌照的正规平台', '高收益必然伴随高风险', '下载陌生投资APP前核实其合法性'],
                "legal_reference": "《证券法》《期货交易管理条例》，未经许可经营证券期货业务违法",
                "hotline": "12386（证监会热线）/ 96110",
                "keywords": ["投资", "理财", "股票", "基金", "期货", "数字货币", "内部消息", "稳赚", "保本"],
                "response_templates": ["您提到了投资相关内容，请务必提高警惕！", "任何承诺'稳赚不赔'的投资都是诈骗陷阱。"],
            },
            {
                "id": "campus_loan", "name": "校园贷诈骗", "short_name": "校园贷", "emoji": "🎓",
                "color": "#06b6d4", "risk_level": "high",
                "description": "针对在校学生，以'无抵押低息贷款''快速放款'为诱饵，通过套路合同、高利贷利率等方式骗取贷款或实施敲诈勒索。",
                "characteristics": ['以"无抵押、低利率、秒放款"为宣传', '合同中隐藏超高利率和违约金条款', '通过"以贷还贷"让学生陷入债务螺旋'],
                "typical_script": ['"同学，需要钱吗？我们专门做学生贷款，利息很低"', '"只需要身份证和学生证，10分钟放款"'],
                "red_flags": ['宣传"无需征信""学生专属"', '利率远高于年化24%', '以威胁、骚扰方式催款'],
                "prevention": ['有资金需求应通过家庭、学校、正规银行解决', '不向非正规机构借贷', '仔细阅读合同每一条款'],
                "legal_reference": "银保监会规定年化利率超过36%的贷款无效",
                "hotline": "12345（政务热线）/ 110",
                "keywords": ["贷款", "借款", "校园贷", "分期", "低息", "无抵押", "学生贷", "网贷", "催收"],
                "response_templates": ["您提到了借贷相关问题，请务必谨慎！", "关于资金需求，应优先联系家人或学校。"],
            },
            {
                "id": "romance_scam", "name": "网恋交友诈骗", "short_name": "网恋诈骗", "emoji": "💔",
                "color": "#f97316", "risk_level": "high",
                "description": "通过社交软件、婚恋网站等渠道，以谈恋爱或交朋友为幌子，长期情感投入后骗取财物。",
                "characteristics": ['主动搭讪，热情洋溢，展示"成功人生"', '频繁嘘寒问暖，建立强烈情感依赖', '回避见面或视频，理由各种各样'],
                "typical_script": ['"我是做金融投资的，一个人很孤独"', '"遇见你是我最大的幸运"', '"我现在资金周转困难，能暂借我5000吗"'],
                "red_flags": ['从未见过真人', '过早表白或说爱', '很快要求借钱或引导投资'],
                "prevention": ['网络结识的朋友要及时进行视频核实', '不要向网恋对象转账', '交友前核实对方身份'],
                "legal_reference": "《刑法》第266条：诈骗罪",
                "hotline": "96110（反诈专线）",
                "keywords": ["网恋", "交友", "相亲", "男友", "女友", "借钱", "转账", "海归"],
                "response_templates": ["您描述的情况与网恋诈骗的特征高度吻合！", "网络上建立的感情关系需要特别谨慎。"],
            },
            {
                "id": "telecom", "name": "电信诈骗", "short_name": "电信诈骗", "emoji": "📱",
                "color": "#6366f1", "risk_level": "high",
                "description": "通过电话、短信、即时通讯等方式，冒充亲友、客服、官方机构等，以各种理由诱骗转账汇款的诈骗行为的总称。",
                "characteristics": ['利用改号软件冒充亲友或官方号码', '以紧急情况制造恐慌', '冒充电商客服称退款需要操作'],
                "typical_script": ['"妈，我出事了在派出所，你赶紧给我打1万块"', '"您好，我是XX平台客服，您的账户有问题"'],
                "red_flags": ['要求立即转账，不允许核实', '要求提供验证码或银行卡密码', '自称官方但通过私人账号收款'],
                "prevention": ['收到紧急转账请求必须先核实', '不点击短信中的陌生链接', '验证码不能告诉任何人'],
                "legal_reference": "《网络安全法》《反电信网络诈骗法》",
                "hotline": "96110（反诈专线）/ 12321",
                "keywords": ["电话", "短信", "链接", "验证码", "客服", "退款", "中奖"],
                "response_templates": ["您描述的内容包含多个电信诈骗的典型特征。", "遇到要求转账或提供验证码的情况，请先挂断电话核实。"],
            },
        ]

        for ft_data in fraud_types_data:
            ft = FraudType(
                id=ft_data["id"], name=ft_data["name"], short_name=ft_data["short_name"],
                emoji=ft_data["emoji"], color=ft_data["color"], risk_level=ft_data["risk_level"],
                description=ft_data["description"],
                characteristics=json.dumps(ft_data["characteristics"], ensure_ascii=False),
                typical_script=json.dumps(ft_data["typical_script"], ensure_ascii=False),
                red_flags=json.dumps(ft_data["red_flags"], ensure_ascii=False),
                prevention=json.dumps(ft_data["prevention"], ensure_ascii=False),
                legal_reference=ft_data["legal_reference"], hotline=ft_data["hotline"],
                keywords=json.dumps(ft_data["keywords"], ensure_ascii=False),
                response_templates=json.dumps(ft_data["response_templates"], ensure_ascii=False),
                case_count=100 + hash(ft_data["id"]) % 500,
                view_count=1000 + hash(ft_data["id"]) % 5000,
                created_at=now(), updated_at=now(),
            )
            db.add(ft)

        # ============ 真实案例 ============
        cases_data = [
            ("brushing", "大学生刷单被骗3万元", "某大学生看到兼职广告，加入刷单群后前两单正常返利。第三单要求充值1000元'完成连单'，随后以各种理由要求继续充值，最终损失3万余元。", "3万余元"),
            ("brushing", "兼职刷单逐步升级", "受害者最初每单返佣5-10元，陆续完成10余单。骗子称出现'异常订单'需缴纳保证金解封，一步步诱导充值，损失超8万元。", "8万余元"),
            ("impersonation", "老人被骗退休金47万", "退休老人接到'警察'电话称其账户涉及洗钱，被要求转移全部积蓄到'安全账户'配合调查。老人分3次转账共47万元后发觉被骗。", "47万元"),
            ("impersonation", "大学生遭遇AI换脸诈骗", "某大学生接到视频电话，对方使用AI技术伪装成'警察'。学生在恐慌中转账8万元，后经家长劝阻发现是诈骗。", "8万元"),
            ("fake_investment", "'杀猪盘'诈骗案", "受害者通过婚恋网站认识'成功人士'，对方热情关怀数月后推荐'内部投资平台'。受害者陆续投入78万元，提现时平台消失。", "78万元"),
            ("campus_loan", "大学生陷入贷款螺旋", "大一学生借款3000元，利率合同中实为月息10%。到期还不上被诱导以贷还贷，半年后债务滚至5万余元，被威胁骚扰家人。", "5万余元"),
            ("romance_scam", "网恋对象引导投资被骗", "受害者在交友软件认识'海归金融男'，恋爱3个月后被引导投资'内部平台'，累计转账32万元，平台随后无法访问。", "32万元"),
            ("telecom", "'失联'引发的转账骗局", "受害者接到'儿子'电话称在外出事被拘留需要交保证金。受害者紧急汇款3万元后儿子回电才发现被骗。", "3万元"),
        ]
        for ft_id, title, summary, loss in cases_data:
            db.add(FraudCase(fraud_type_id=ft_id, title=title, summary=summary, loss=loss,
                             created_at=now()))

        # ============ 情景模拟 ============
        scenario_data = [
            {
                "id": "brushing_trap", "title": "刷单陷阱", "fraud_type_id": "brushing",
                "emoji": "📦", "difficulty": "easy",
                "description": "你收到了一条\u201c轻松赚钱\u201d的消息，跟随故事看看你能否识破骗局。",
                "total_points": 150, "estimated_minutes": 5,
                "completion_message": "太棒了！你成功识破了刷单诈骗。记住：任何要求先垫付本金的\u201c兼职\u201d都是骗局！",
                "steps": [
                    {
                        "narrative": "某个下午，你收到一条陌生微信消息。",
                        "scammer_message": "同学你好！我是某宝商家，最近店铺需要提升销量，招几个兼职刷单员，每单佣金10-50元，有意向吗？",
                        "question": "你会如何回应？",
                        "choices": [
                            ("A", "感兴趣！怎么操作？", False, "危险！刷单是违法行为，轻信会让你陷入骗局。", 0),
                            ("B", "不理睬，直接拉黑", True, "正确！陌生人通过社交软件发送刷单招募信息是高危信号。", 50),
                            ("C", "问清楚再说，了解一下也无妨", False, "不建议！进一步接触会让你暴露更多个人信息。", 10),
                        ],
                    },
                    {
                        "narrative": "对方发来'任务说明'，声称第一单只需要充值100元，任务完成后返还110元。",
                        "scammer_message": "放心，第一单金额小，完成后立刻到账。你先充值100元到这个账户，我来帮你发任务。",
                        "question": "这时候你应该怎么做？",
                        "choices": [
                            ("A", "先充100元试试，万一是真的呢", False, "千万不要！这就是骗局的第一步。", 0),
                            ("B", "立即停止并举报这个账号", True, "完全正确！要求先垫付资金才能接任务，是刷单诈骗的核心手法。", 50),
                            ("C", "要求对方先打钱给你", False, "对方不会同意，还会用各种理由说服你先打款。", 15),
                        ],
                    },
                    {
                        "narrative": "你的朋友小李已经转了3次钱给对方，现在说出现了'异常订单'，要求再充值2000元。",
                        "question": "你会怎么建议小李？",
                        "choices": [
                            ("A", "建议小李再充，万一是真的可以追回", False, "这正是骗子希望你说的！继续付只会亏更多。", 0),
                            ("B", "告诉小李这是诈骗，立即停止并拨打110报警", True, "正确！'异常订单''缴纳保证金'是典型话术。", 50),
                            ("C", "让小李自己判断", False, "在关键时刻，帮助朋友识别诈骗非常重要。", 10),
                        ],
                    },
                ],
            },
            {
                "id": "police_call", "title": "假警察来电", "fraud_type_id": "impersonation",
                "emoji": "⚖️", "difficulty": "medium",
                "description": "你接到一个自称是公安局的电话，对方说你涉及一起案件。你能保持冷静识破骗局吗？",
                "total_points": 150, "estimated_minutes": 6,
                "completion_message": "出色的判断力！公安机关绝不会通过电话要求你转账。",
                "steps": [
                    {
                        "narrative": "你接到一个电话，对方声称是市公安局刑侦大队的警察。",
                        "scammer_message": "你好，我是**市公安局刑侦大队的民警，你的身份证被人用于一起重大洗钱案件。",
                        "question": "你的第一反应是什么？",
                        "choices": [
                            ("A", "非常恐慌，立即表示配合", False, "骗子就是利用你的恐慌心理！", 0),
                            ("B", "保持冷静，要求对方提供警号和单位电话核实", True, "非常正确！保持冷静是关键。", 50),
                            ("C", "挂断电话，但不知道该怎么办", False, "挂断是对的，但应主动拨打110核实。", 20),
                        ],
                    },
                    {
                        "narrative": "对方说可以提供'案件编号'，并发来一个带有公安标志的文件。",
                        "scammer_message": "此案涉及国家安全，你绝对不能告诉家人朋友，否则以妨碍司法处理！",
                        "question": "面对这种情况，你会？",
                        "choices": [
                            ("A", "下载文件查看，告诉对方不会乱说", False, "危险！陌生文件可能含有病毒。'保密'要求是让你无法得到家人帮助。", 0),
                            ("B", "立即告诉家人，并一起去最近的派出所核实", True, "完全正确！真实的司法调查不会要求你保密。", 50),
                            ("C", "独自去派出所核实", False, "去派出所核实是对的，但告知家人同样重要。", 30),
                        ],
                    },
                    {
                        "narrative": "邻居王阿姨接到类似电话三天了，对方要求她将30万积蓄转到'安全账户'。",
                        "question": "你会如何帮助王阿姨？",
                        "choices": [
                            ("A", "告诉她赶快转账，免得被抓", False, "这会让王阿姨损失30万！公安机关绝不会要求转账。", 0),
                            ("B", "陪她立即拨打110报警，并帮她阻止转账", True, "完全正确！立即报警并阻止转账是最重要的两步。", 50),
                            ("C", "建议她先转一部分看看情况", False, "绝对不可以！一旦转账，钱几乎无法追回。", 0),
                        ],
                    },
                ],
            },
            {
                "id": "investment_trap", "title": "投资理财陷阱", "fraud_type_id": "fake_investment",
                "emoji": "📈", "difficulty": "hard",
                "description": "你在社交软件认识了一位'金融专家'，对方热情地推荐你投资。",
                "total_points": 200, "estimated_minutes": 8,
                "completion_message": "你识破了'杀猪盘'诈骗！记住：任何声称'稳赚不赔'的投资都是骗局。",
                "steps": [
                    {
                        "narrative": "你在微信群里认识了'Kevin'，自称是在香港做金融的华人。",
                        "scammer_message": "朋友，我最近在操作一个内部项目，收益很不错，想带你一起做，你有兴趣吗？",
                        "question": "你会怎么回应？",
                        "choices": [
                            ("A", "很感兴趣，让他详细介绍", False, "这正是骗局开始的地方。", 0),
                            ("B", "婉拒，并提出线下见面核实对方身份", True, "正确！任何网上认识的人提出投资合作，都应先核实真实身份。", 60),
                            ("C", "问他收益率多少，考虑一下", False, "一旦你开始讨论收益，就已经被引入了骗局的轨道。", 10),
                        ],
                    },
                    {
                        "narrative": "Kevin拒绝见面，但发来一个'内部投资平台'APP和'收益截图'。",
                        "scammer_message": "你先下这个APP，注册后只需要投1000元体验一下，这是我的收益截图。",
                        "question": "你应该怎么做？",
                        "choices": [
                            ("A", "下载APP，先投1000元试试", False, "危险！所谓'内部平台'实际是骗子自建的软件。", 0),
                            ("B", "在应用商店搜索该APP，发现搜不到，立即警惕并拒绝", True, "非常机智！正规投资平台都在官方应用商店上架。", 70),
                            ("C", "要求看他的身份证和金融从业资质", False, "骗子会提供伪造证件。最重要的是不要下载非官方渠道的APP。", 30),
                        ],
                    },
                ],
            },
            {
                "id": "campus_loan_trap", "title": "校园贷危机", "fraud_type_id": "campus_loan",
                "emoji": "🎓", "difficulty": "medium",
                "description": "开学第一个月生活费用超支，你遇到了一个'超方便低利息'的贷款广告。",
                "total_points": 150, "estimated_minutes": 5,
                "completion_message": "你成功避开了校园贷陷阱！遇到资金困难，应优先联系家人、学校或正规银行。",
                "steps": [
                    {
                        "narrative": "开学第一个月，你超支了2000元。在宿舍楼道看到一张广告。",
                        "question": "你会怎么做？",
                        "choices": [
                            ("A", "扫码借2000元，很快还上就行了", False, "危险！'无需父母知晓'是让你失去监督保护的手段。", 0),
                            ("B", "联系家人说明情况，请家人支援", True, "这是最正确的选择！家人是你最可靠的支持。", 50),
                            ("C", "先查一下利率和条款再说", False, "更好的选择是联系家人或学校资助中心。", 20),
                        ],
                    },
                    {
                        "narrative": "朋友小张已经借了3000元，月利率2%，本月还不上。贷款公司说可以'转贷'。",
                        "scammer_message": "没关系，你可以在我们这再借4000元，用来还上个月的3000元加利息。",
                        "question": "你会如何建议小张？",
                        "choices": [
                            ("A", "同意转贷，至少这个月不用还了", False, "这是'债务螺旋'的开始！每次转贷本金都在增加。", 0),
                            ("B", "帮小张联系家人，一起解决当前债务", True, "正确！越早让家人介入越好。", 50),
                            ("C", "建议小张去其他平台借钱还这笔", False, "这同样是以贷还贷，会导致债务越来越多。", 0),
                        ],
                    },
                ],
            },
        ]

        for sd in scenario_data:
            s = Scenario(
                id=sd["id"], title=sd["title"], fraud_type_id=sd["fraud_type_id"],
                emoji=sd["emoji"], difficulty=sd["difficulty"], description=sd["description"],
                total_points=sd["total_points"], estimated_minutes=sd["estimated_minutes"],
                completion_message=sd["completion_message"],
                created_at=now(), updated_at=now(),
            )
            db.add(s)
            await db.flush()

            for i, step in enumerate(sd["steps"]):
                st = ScenarioStep(
                    scenario_id=s.id, step_order=i + 1,
                    narrative=step["narrative"],
                    scammer_message=step.get("scammer_message", ""),
                    question=step["question"],
                )
                db.add(st)
                await db.flush()

                for choice_label, text, is_correct, feedback, points in step["choices"]:
                    db.add(ScenarioChoice(
                        step_id=st.id, choice_label=choice_label,
                        text=text, is_correct=1 if is_correct else 0,
                        feedback=feedback, points=points,
                    ))

        # ============ 风险规则 ============
        risk_rules_data = [
            ("转账关键词检测", "已经转账|已付款|付了钱|已汇款|打款成功|我转了", "critical", "通用",
             "keyword", "您已经转账！请立即拨打110报警，并联系银行紧急止付！"),
            ("安全账户话术", "安全账户|配合调查|涉嫌洗钱|冻结账户|你的卡", "critical", "冒充公检法",
             "context", "高度警惕！'安全账户''配合调查'是冒充公检法诈骗的典型话术。"),
            ("充值垫付检测", "充值.*返|垫付.*退回|先付.*再|保证金|解冻费", "high", "刷单返利",
             "pattern", "要求您'先付钱'才能获得收益是诈骗的典型特征！"),
            ("可疑链接检测", "链接.*下载|网址.*打开|APP.*安装|软件.*让我", "medium", "通用",
             "pattern", "注意！点击陌生链接或安装未知APP可能导致资金损失。"),
            ("高额回报投资", "高额回报|稳赚|保本|内部.*消息|推荐.*股票|带你.*赚", "high", "虚假投资",
             "context", "任何声称'稳赚不赔''高额回报'的投资都存在极大风险！"),
            ("校园贷款检测", "学生.*贷款|校园贷|无抵押|秒到账|零门槛", "high", "校园贷",
             "keyword", "校园贷是专门针对学生的诈骗陷阱，请务必谨慎。"),
            ("网恋借钱检测", "网恋|网友.*借钱|要钱.*见面|红包.*返还", "medium", "网恋交友",
             "context", "网络上认识的朋友索要钱财是诈骗的高发场景。"),
            ("紧急求助话术", "出事了|快转|急用|救命|马上.*钱", "critical", "电信诈骗",
             "context", "紧急求助可能利用亲情实施诈骗，务必核实！"),
        ]
        for rdata in risk_rules_data:
            db.add(RiskRule(
                name=rdata[0], pattern=rdata[1], level=rdata[2], fraud_type=rdata[3],
                intent_type=rdata[4], message=rdata[5], status="active",
                hit_count=hash(rdata[0]) % 2000, precision=80 + hash(rdata[0]) % 15,
                created_at=now(),
            ))

        # ============ 系统设置 ============
        settings_data = [
            ("site_name", "智盾反诈管理后台", "系统名称", "基础设置"),
            ("risk_threshold_low", "30", "低风险阈值", "风险规则"),
            ("risk_threshold_medium", "60", "中风险阈值", "风险规则"),
            ("risk_threshold_high", "80", "高风险阈值", "风险规则"),
            ("auto_block_enabled", "true", "自动拦截开关", "风险规则"),
            ("points_per_chat", "5", "每次对话奖励积分", "积分规则"),
            ("points_per_scenario", "50", "完成情景模拟奖励积分", "积分规则"),
            ("points_per_report", "20", "有效举报奖励积分", "积分规则"),
            ("points_per_invite", "30", "邀请好友双方各得积分", "积分规则"),
            ("session_timeout", "30", "会话超时时间(分钟)", "安全设置"),
            ("maintain_mode", "false", "维护模式", "系统状态"),
        ]
        for key, value, desc, category in settings_data:
            db.add(SystemSetting(key=key, value=value, description=desc, category=category, updated_at=now()))

        # ============ 数据字典 ============
        dict_data = [
            ("风险等级", "低风险", "low", "风险程度较低", "#10b981", 1),
            ("风险等级", "中风险", "medium", "存在一定风险", "#f59e0b", 2),
            ("风险等级", "高风险", "high", "风险较高", "#ef4444", 3),
            ("风险等级", "极高风险", "critical", "极度危险", "#dc2626", 4),
            ("举报类型", "诈骗", "fraud", "涉及诈骗行为", "", 1),
            ("举报类型", "骚扰", "harassment", "骚扰、威胁等行为", "", 2),
            ("举报类型", "垃圾信息", "spam", "垃圾广告", "", 3),
            ("举报类型", "钓鱼", "phishing", "钓鱼网站/链接", "", 4),
            ("举报状态", "待处理", "pending", "等待处理", "", 1),
            ("举报状态", "处理中", "processing", "正在处理", "", 2),
            ("举报状态", "已处理", "resolved", "处理完成", "", 3),
            ("举报状态", "已驳回", "rejected", "举报不成立", "", 4),
            ("黑名单类型", "网址", "url", "恶意网址", "", 1),
            ("黑名单类型", "手机号", "phone", "诈骗电话", "", 2),
            ("黑名单类型", "账号", "account", "诈骗账号", "", 3),
            ("积分类型", "获得", "earn", "通过任务获得积分", "", 1),
            ("积分类型", "奖励", "bonus", "活动奖励积分", "", 2),
            ("积分类型", "消费", "spend", "积分商城消费", "", 3),
            ("积分类型", "邀请奖励", "invite", "邀请好友获得积分", "", 4),
            ("积分类型", "扣除", "penalty", "违规扣除积分", "", 5),
        ]
        for cat, label, val, desc, color, order in dict_data:
            db.add(DictItem(category=cat, label=label, value=val, description=desc, color=color, sort_order=order))

        # ============ 初始活动 ============
        db.add(Activity(
            name="反诈知识答题挑战赛", type="online", status="active",
            description="参与反诈知识在线答题，赢取丰厚积分奖励！",
            cover_color="#4F6EF7", reward_points=500, max_participants=2000,
            current_participants=1456,
            rules=json.dumps(["每人每天可答题3次", "每答对1题获得5积分"], ensure_ascii=False),
            target_audience="全体用户", created_by="管理员", featured=1,
            start_time=now(), end_time="2026-12-31 23:59:59",
            created_at=now(), updated_at=now(),
        ))
        db.add(Activity(
            name="邀请好友得双倍积分", type="reward", status="active",
            description="邀请新用户注册并完成首次对话，双方均可获得双倍积分奖励！",
            cover_color="#f59e0b", reward_points=200, max_participants=0,
            current_participants=0,
            rules=json.dumps(["每邀请1位新用户奖励20积分"], ensure_ascii=False),
            target_audience="全体用户", created_by="管理员", featured=1,
            start_time=now(), end_time="2026-12-31 23:59:59",
            created_at=now(), updated_at=now(),
        ))

        # ============ 黑名单示例 ============
        db.add(Blacklist(type="url", value="https://fraud-site-example.com", reason="被多次举报为钓鱼网站",
                         source="系统检测", status="active", created_at=now()))
        db.add(Blacklist(type="phone", value="13800138001", reason="被举报为诈骗电话",
                         source="用户举报", status="active", created_at=now()))

        # ============ 校园排行榜 ============
        campus_data = [
            ("北京大学", "北京大学反诈先锋队", "#4F6EF7"),
            ("清华大学", "清华大学安全卫士团", "#f59e0b"),
            ("浙江大学", "浙江大学防诈联盟", "#10b981"),
            ("复旦大学", "复旦大学智慧防护队", "#ef4444"),
            ("上海交通大学", "上海交大反诈志愿团", "#8b5cf6"),
        ]
        campus_map = {}
        for cname, cdesc, ccolor in campus_data:
            c = Campus(
                name=cname,
                description=cdesc,
                cover_color=ccolor,
                created_by="admin",
                member_count=0,
                status="active",
                created_at=now(),
            )
            db.add(c)
            campus_map[cname] = c
        await db.flush()

        # 让测试用户加入北京大学
        if "北京大学" in campus_map:
            beida = campus_map["北京大学"]
            beida.member_count = 1
            db.add(CampusMember(
                campus_id=beida.id,
                user_id=test_user.id,
                joined_at=now(),
            ))


        # ============ 欢迎通知 ============
        db.add(Notification(id="welcome1", user_id="all", title="欢迎使用智盾反诈",
                content="智能反诈助手为你保驾护航，有任何疑问可以随时与AI助手对话",
                type="info", source="system", link="/chat", read=0, created_at=now()))
        db.add(Notification(id="welcome2", user_id="all", title="反诈知识库已更新",
                content="新增多种诈骗类型识别与防范指南，快来学习吧",
                type="success", source="system", link="/knowledge", read=0, created_at=now()))
        db.add(Notification(id="welcome3", user_id="all", title="安全提醒",
                content="如遇可疑情况，请立即拨打96110反诈热线",
                type="alert", source="risk", link="", read=0, created_at=now()))

        # ============ 积分商城奖品 ============
        prizes_data = [
            ("反诈知识手册", "精选反诈知识要点合集，覆盖7大常见诈骗类型，随身携带随时查阅", "📖", 100, 200, "physical", 1),
            ("反诈卫士勋章(实物)", "限量版金属徽章，精美设计展现你的反诈精神", "🎖️", 200, 100, "physical", 2),
            ("定制手机壳", "专属反诈主题定制手机壳，醒目提醒远离诈骗", "📱", 300, 150, "physical", 3),
            ("话费充值10元", "10元话费直充，立即到账", "💳", 150, 500, "voucher", 4),
            ("视频会员月卡", "主流视频平台会员月卡一张", "🎬", 250, 200, "voucher", 5),
            ("智能语音助手额度包", "额外获得50条智能语音识别额度", "🎤", 80, 999, "virtual", 6),
            ("AI图片检测额度包", "额外获得30次AI图片风险检测次数", "🔍", 120, 999, "virtual", 7),
            ("防诈纪念T恤", "限量款防诈主题纪念T恤，让反诈更时尚", "👕", 400, 80, "physical", 8),
        ]
        for pname, pdesc, pemoji, ppoints, pstock, pcat, porder in prizes_data:
            db.add(Prize(
                id=f"prize_{pname}",
                name=pname, description=pdesc, emoji=pemoji,
                points_required=ppoints, stock=pstock,
                category=pcat, sort_order=porder,
                created_at=now(), updated_at=now(),
            ))

        # ============ 自我学习数据 ============
        await _seed_self_learn_data(db)
        # ============ 操作日志种子数据 ============
        await _seed_operation_logs(db, admin)
        # ============ AI 引擎实时数据 ============
        await _seed_ai_engine_data(db)
        await db.commit()
        print("[seed] 数据库初始化完成！")


if __name__ == "__main__":
    import asyncio
    asyncio.run(seed_all())
