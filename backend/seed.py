"""种子数据 - 初始化数据库"""
import json
from datetime import datetime, timezone
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from passlib.hash import bcrypt
from database import async_session
from models.user import User, Badge, PointsRecord
from models.knowledge import FraudType, FraudCase, Scenario, ScenarioStep, ScenarioChoice, RiskRule
from models.management import SystemSetting, DictItem, Activity, OperationLog
from models.interaction import Blacklist
from models.ai import ModelConfig, PromptTemplate
from models.notification import Notification

now = lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


async def seed_all():
    async with async_session() as db:
        # 检查是否已初始化
        result = await db.execute(select(User).where(User.username == "admin"))
        if result.scalar_one_or_none():
            print("[seed] 数据库已有数据，跳过初始化")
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
            ("first_chat", "初识守护", "🌱", "首次使用反诈助手", 1),
            ("first_scenario", "勇闯难关", "⚔️", "完成第一个情景模拟", 2),
            ("all_scenarios", "反诈达人", "🏆", "完成所有情景模拟", 3),
            ("first_report", "举报先锋", "🚩", "首次举报可疑内容", 4),
            ("knowledge_explorer", "知识探索者", "📚", "浏览5种以上诈骗类型", 5),
            ("points_100", "积分新星", "⭐", "累计获得100积分", 6),
            ("points_500", "反诈卫士", "🛡️", "累计获得500积分", 7),
            ("points_1000", "守护英雄", "🦸", "累计获得1000积分", 8),
        ]
        for bid, bname, bemoji, bdesc, border in badges_data:
            db.add(Badge(id=bid, name=bname, emoji=bemoji, description=bdesc,
                         condition_type=bid, sort_order=border))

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
            ("积分类型", "扣除", "penalty", "违规扣除积分", "", 4),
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

        await db.commit()
        print("[seed] 数据库初始化完成！")


if __name__ == "__main__":
    import asyncio
    asyncio.run(seed_all())
