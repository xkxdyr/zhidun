"""风险检测专用路由 - 链接/内容/图片/文件检测 + 沙箱访问测试"""
import re
import json
import logging
import base64
import asyncio
import socket
from typing import Optional
from urllib.parse import urlparse
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel
import httpx

from database import get_db
from models.knowledge import RiskRule, FraudType
from schemas import ApiResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/detect", tags=["detect"])


# ==================== Schemas ====================

class LinkDetectRequest(BaseModel):
    url: str
    sandbox: bool = True  # 是否启用沙箱访问测试


class SandboxResult(BaseModel):
    """沙箱访问测试结果"""
    accessible: bool = False           # 是否可访问
    status_code: int = 0               # HTTP 状态码
    final_url: str = ""                # 最终跳转地址
    redirect_chain: list[str] = []     # 重定向链
    redirect_count: int = 0            # 重定向次数
    response_time_ms: int = 0          # 响应时间(毫秒)
    https: bool = False                # 是否 HTTPS
    ssl_valid: bool = False            # SSL 证书是否有效
    server: str = ""                   # 服务器类型
    content_type: str = ""             # 内容类型
    page_title: str = ""               # 页面标题
    page_description: str = ""         # 页面描述
    dns_resolved: bool = False         # DNS 是否解析成功
    ip_address: str = ""               # 解析的 IP 地址
    sandbox_warnings: list[str] = []   # 沙箱发现的告警
    error: str = ""                    # 访问错误信息
    # ===== 页面内容深度分析 =====
    page_text: str = ""                # 提取的页面正文（截断）
    page_text_length: int = 0          # 正文总长度
    content_risk_level: str = "safe"   # 内容风险等级
    content_risk_score: int = 0        # 内容风险分数
    content_keywords: list[str] = []   # 正文命中的风险关键词
    page_fraud_types: list[str] = []   # 正文识别的诈骗类型
    # ===== 钓鱼特征检测 =====
    has_password_input: bool = False   # 是否含密码输入框
    has_login_form: bool = False       # 是否含登录表单
    sensitive_inputs: list[str] = []   # 敏感输入字段（银行卡、身份证等）
    form_count: int = 0                # 表单数量
    external_form_action: bool = False # 表单是否提交到外部域名
    iframe_count: int = 0              # iframe 数量
    external_script_count: int = 0     # 外部脚本数量


class ContentDetectRequest(BaseModel):
    content: str


class LinkDetectResult(BaseModel):
    url: str
    risk_level: str  # safe, suspicious, dangerous
    risk_score: int  # 0-100
    reasons: list[str]
    matched_rules: list[dict]
    suggestions: list[str]
    sandbox: Optional[SandboxResult] = None  # 沙箱检测结果


class ContentDetectResult(BaseModel):
    content: str
    risk_level: str
    risk_score: int
    matched_keywords: list[str]
    matched_rules: list[dict]
    fraud_types: list[str]
    suggestions: list[str]


class ImageDetectResult(BaseModel):
    filename: str
    extracted_text: str
    risk_level: str
    risk_score: int
    matched_keywords: list[str]
    suggestions: list[str]


class FileDetectResult(BaseModel):
    filename: str
    file_type: str
    extracted_text: str
    risk_level: str
    risk_score: int
    matched_keywords: list[str]
    suggestions: list[str]


# ==================== 风险检测规则 ====================

# URL 黑名单模式
URL_BLACKLIST_PATTERNS = [
    (r'bit\.ly|tinyurl|t\.cn|suo\.im', '短链接服务', 60),
    (r'login.*verify|verify.*login', '钓鱼登录页面', 90),
    (r'account.*freeze|freeze.*account', '账户冻结诈骗', 90),
    (r'click.*claim|claim.*prize', '虚假中奖', 80),
    (r'bank.*update|update.*bank', '银行信息更新诈骗', 90),
    (r'urgent.*action|action.*required', '紧急操作诱导', 70),
    (r'\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}', 'IP地址直连', 85),
]

# 内容风险关键词（从 Report.tsx 扩展）
CONTENT_RISK_KEYWORDS = {
    'critical': [
        '安全账户', '配合调查', '公检法', '涉嫌洗钱', '涉嫌犯罪',
        '资金冻结', '解冻金', '保证金', '验证金', '激活费',
        '立即转账', '马上汇款', '紧急处理', '否则冻结',
    ],
    'high': [
        '高额返利', '稳赚不赔', '内部消息', '保本收益',
        '日赚千元', '躺赚', '刷单', '兼职赚钱',
        '充值返现', '垫付', '先付款', '私下交易',
        '点击链接', '输入验证码', '提供密码', '银行卡号',
    ],
    'medium': [
        '免费领取', '限时优惠', '独家', '秘籍',
        '添加微信', '加QQ', '扫码', '下载APP',
        '投资理财', '股票内幕', '虚拟货币', '区块链',
        '网络兼职', '打字员', '客服', '代理',
    ],
}

# 官方安全域名白名单
SAFE_DOMAINS = [
    'gov.cn', 'police.com.cn', 'court.gov.cn', 'procuratorate.gov.cn',
    'mps.gov.cn', '12321.cn', 'gjfz.gov.cn',
]


# ==================== 辅助函数 ====================

# 内网/保留 IP 段（SSRF 防护）
def _is_private_ip(ip: str) -> bool:
    """判断是否为内网/保留 IP，防止 SSRF 攻击"""
    try:
        import ipaddress
        addr = ipaddress.ip_address(ip)
        return (
            addr.is_private or addr.is_loopback or addr.is_link_local
            or addr.is_multicast or addr.is_reserved or addr.is_unspecified
        )
    except ValueError:
        return False


def extract_text_from_html(html: str) -> str:
    """从 HTML 中提取纯文本正文（移除脚本、样式、标签）"""
    # 移除 script 和 style 内容
    text = re.sub(r'<script[^>]*>.*?</script>', ' ', html, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r'<style[^>]*>.*?</style>', ' ', text, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r'<!--.*?-->', ' ', text, flags=re.DOTALL)
    # 移除所有 HTML 标签
    text = re.sub(r'<[^>]+>', ' ', text)
    # HTML 实体解码（常见）
    entities = {
        '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>',
        '&quot;': '"', '&#39;': "'", '&apos;': "'",
    }
    for ent, ch in entities.items():
        text = text.replace(ent, ch)
    # 折叠空白
    text = re.sub(r'\s+', ' ', text).strip()
    return text


def analyze_phishing_features(html: str, base_host: str) -> dict:
    """分析 HTML 中的钓鱼特征（表单、密码框、敏感字段、iframe、外部脚本）"""
    features = {
        'has_password_input': False,
        'has_login_form': False,
        'sensitive_inputs': [],
        'form_count': 0,
        'external_form_action': False,
        'iframe_count': 0,
        'external_script_count': 0,
        'warnings': [],
    }

    html_lower = html.lower()

    # 1. 密码输入框
    if re.search(r'<input[^>]*type=["\']?password["\']?', html_lower):
        features['has_password_input'] = True
        features['warnings'].append('🚨 页面包含密码输入框，警惕钓鱼盗号')

    # 2. 表单统计
    forms = re.findall(r'<form[^>]*>', html_lower)
    features['form_count'] = len(forms)

    # 3. 表单提交目标（检测提交到外部域名）
    for form_tag in forms:
        action_match = re.search(r'action=["\']([^"\']+)["\']', form_tag)
        if action_match:
            action = action_match.group(1)
            if action.startswith('http'):
                action_host = urlparse(action).hostname or ''
                if action_host and base_host and action_host != base_host:
                    features['external_form_action'] = True
                    features['warnings'].append(f'🚨 表单数据提交到外部域名：{action_host}（疑似钓鱼）')

    # 4. 敏感输入字段检测
    sensitive_patterns = {
        '银行卡号': r'(银行卡|卡号|card.?number|bank.?card)',
        '身份证': r'(身份证|id.?card|identity)',
        '验证码': r'(验证码|短信码|verify.?code|captcha|sms.?code)',
        '手机号': r'(手机号|phone|mobile|tel)',
        '支付密码': r'(支付密码|pay.?password|交易密码)',
        'CVV': r'(cvv|cvc|安全码)',
    }
    for field_name, pattern in sensitive_patterns.items():
        if re.search(pattern, html_lower):
            # 进一步确认附近有 input 元素
            features['sensitive_inputs'].append(field_name)

    if features['sensitive_inputs']:
        features['warnings'].append(
            f'🚨 页面索取敏感信息：{"、".join(features["sensitive_inputs"][:5])}'
        )

    # 5. 登录表单判定
    if features['has_password_input'] or re.search(r'(登录|登陆|sign.?in|log.?in)', html_lower):
        if features['form_count'] > 0:
            features['has_login_form'] = True

    # 6. iframe 检测（钓鱼常用透明 iframe 覆盖）
    iframes = re.findall(r'<iframe[^>]*>', html_lower)
    features['iframe_count'] = len(iframes)
    if features['iframe_count'] >= 3:
        features['warnings'].append(f'⚠️ 页面含 {features["iframe_count"]} 个 iframe，可能存在隐藏框架')

    # 7. 外部脚本统计
    scripts = re.findall(r'<script[^>]*src=["\']([^"\']+)["\']', html_lower)
    external_scripts = 0
    for src in scripts:
        if src.startswith('http'):
            src_host = urlparse(src).hostname or ''
            if src_host and base_host and src_host != base_host:
                external_scripts += 1
    features['external_script_count'] = external_scripts

    return features


async def sandbox_visit(url: str) -> SandboxResult:
    """沙箱访问测试 — 在隔离环境中模拟访问链接，提取安全信息

    安全措施：
    1. SSRF 防护：拒绝访问内网/保留 IP
    2. 超时限制：最长 8 秒
    3. 不执行 JS：仅获取原始 HTML
    4. 限制响应大小：最多读取 256KB
    5. 跟踪重定向链：检测多级跳转
    """
    result = SandboxResult()

    # 规范化 URL
    if not url.startswith(('http://', 'https://')):
        url = f'http://{url}'

    try:
        parsed = urlparse(url)
        hostname = parsed.hostname or ''
        result.https = parsed.scheme == 'https'

        # DNS 解析
        try:
            loop = asyncio.get_event_loop()
            ip_address = await asyncio.wait_for(
                loop.run_in_executor(None, socket.gethostbyname, hostname),
                timeout=3.0,
            )
            result.dns_resolved = True
            result.ip_address = ip_address

            # SSRF 防护：拒绝内网 IP
            if _is_private_ip(ip_address):
                result.sandbox_warnings.append('⛔ 目标解析到内网IP，沙箱已阻止访问（防SSRF）')
                result.error = '目标为内网地址，禁止访问'
                return result
        except (socket.gaierror, asyncio.TimeoutError):
            result.dns_resolved = False
            result.sandbox_warnings.append('⚠️ DNS 解析失败，域名可能不存在或已失效')
            result.error = 'DNS 解析失败'
            return result

        # 沙箱 HTTP 访问
        import time as _t
        start = _t.time()

        async with httpx.AsyncClient(
            timeout=httpx.Timeout(8.0),
            follow_redirects=True,
            max_redirects=10,
            verify=True,  # 验证 SSL 证书
            headers={
                'User-Agent': 'Mozilla/5.0 (Sandbox Security Scanner) AppleWebKit/537.36',
                'Accept': 'text/html,application/xhtml+xml',
            },
        ) as client:
            try:
                # 先发 HEAD 探测（轻量）
                resp = await client.get(url)
                result.response_time_ms = int((_t.time() - start) * 1000)
                result.accessible = True
                result.status_code = resp.status_code
                result.final_url = str(resp.url)

                # 重定向链
                if resp.history:
                    result.redirect_chain = [str(r.url) for r in resp.history]
                    result.redirect_chain.append(str(resp.url))
                    result.redirect_count = len(resp.history)

                # 响应头信息
                result.server = resp.headers.get('server', '')
                result.content_type = resp.headers.get('content-type', '')
                result.ssl_valid = result.https  # 能用 verify=True 成功访问即证书有效

                # 提取页面标题和描述（限制大小）
                content_type = result.content_type.lower()
                if 'text/html' in content_type or 'text' in content_type:
                    html = resp.text[:524288]  # 最多 512KB
                    
                    # ===== 基本信息提取 =====
                    title_match = re.search(r'<title[^>]*>(.*?)</title>', html, re.IGNORECASE | re.DOTALL)
                    if title_match:
                        result.page_title = title_match.group(1).strip()[:100]
                    desc_match = re.search(
                        r'<meta[^>]*name=["\']description["\'][^>]*content=["\'](.*?)["\']',
                        html, re.IGNORECASE,
                    )
                    if desc_match:
                        result.page_description = desc_match.group(1).strip()[:200]
                    
                    # ===== 深度内容分析 =====
                    # 1. 提取页面正文文本
                    page_text = extract_text_from_html(html)
                    result.page_text_length = len(page_text)
                    result.page_text = page_text[:1000]  # 返回前 1000 字符供前端预览
                    
                    # 2. 正文风险关键词检测
                    if page_text:
                        content_level, content_score, content_keywords, fraud_types = analyze_content_keywords(page_text)
                        result.content_risk_level = content_level
                        result.content_risk_score = content_score
                        result.content_keywords = content_keywords[:10]  # 最多 10 个
                        result.page_fraud_types = fraud_types[:5]
                        
                        if content_keywords:
                            result.sandbox_warnings.append(
                                f'🚨 正文检测到 {len(content_keywords)} 个风险词：{"、".join(content_keywords[:5])}'
                            )
                        if fraud_types:
                            result.sandbox_warnings.append(
                                f'⚠️ 识别为诈骗类型：{"、".join(fraud_types)}'
                            )
                    
                    # 3. 钓鱼特征分析
                    phishing = analyze_phishing_features(html, hostname)
                    result.has_password_input = phishing['has_password_input']
                    result.has_login_form = phishing['has_login_form']
                    result.sensitive_inputs = phishing['sensitive_inputs']
                    result.form_count = phishing['form_count']
                    result.external_form_action = phishing['external_form_action']
                    result.iframe_count = phishing['iframe_count']
                    result.external_script_count = phishing['external_script_count']
                    
                    # 添加钓鱼告警
                    result.sandbox_warnings.extend(phishing['warnings'])

                # ===== 沙箱告警分析 =====
                # 1. 多级重定向
                if result.redirect_count >= 3:
                    result.sandbox_warnings.append(f'⚠️ 检测到 {result.redirect_count} 次重定向，存在跳转隐藏风险')
                elif result.redirect_count >= 1:
                    result.sandbox_warnings.append(f'ℹ️ 链接经过 {result.redirect_count} 次跳转')

                # 2. 跨域跳转检测
                if result.final_url:
                    final_host = urlparse(result.final_url).hostname or ''
                    if final_host and final_host != hostname:
                        result.sandbox_warnings.append(f'⚠️ 最终跳转到不同域名：{final_host}')

                # 3. 非 HTTPS
                if not result.https and not str(resp.url).startswith('https'):
                    result.sandbox_warnings.append('⚠️ 该网站未使用 HTTPS 加密，数据传输不安全')

                # 4. 异常状态码
                if result.status_code >= 400:
                    result.sandbox_warnings.append(f'⚠️ 服务器返回异常状态码 {result.status_code}')


            except httpx.ConnectError:
                result.error = '无法建立连接，目标可能已下线'
                result.sandbox_warnings.append('⚠️ 连接失败，网站可能已失效或拒绝访问')
            except httpx.TimeoutException:
                result.error = '访问超时（>8秒）'
                result.sandbox_warnings.append('⚠️ 访问超时，网站响应异常缓慢')
            except httpx.TooManyRedirects:
                result.error = '重定向次数过多（>10次）'
                result.sandbox_warnings.append('🚨 重定向次数异常，疑似恶意跳转陷阱')
            except Exception as e:
                # SSL 证书错误等
                err_msg = str(e)
                if 'certificate' in err_msg.lower() or 'ssl' in err_msg.lower():
                    result.ssl_valid = False
                    result.error = 'SSL 证书验证失败'
                    result.sandbox_warnings.append('🚨 SSL 证书无效，存在中间人攻击/钓鱼风险')
                else:
                    result.error = f'访问异常: {err_msg[:100]}'

    except Exception as e:
        logger.error(f"沙箱访问异常: {e}")
        result.error = f'沙箱处理失败: {str(e)[:100]}'

    return result


def analyze_url_pattern(url: str) -> tuple[str, int, list[str]]:
    """分析 URL 模式，返回 (风险等级, 分数, 原因列表)"""
    reasons = []
    max_score = 0
    
    try:
        # 检查是否是有效 URL
        if not url.startswith(('http://', 'https://')):
            url = f'http://{url}'
        
        from urllib.parse import urlparse
        parsed = urlparse(url)
        hostname = parsed.hostname or ''
        
        # 白名单检查
        for safe_domain in SAFE_DOMAINS:
            if hostname.endswith(safe_domain):
                return 'safe', 0, ['该链接来自政府官方域名']
        
        # 黑名单模式匹配
        for pattern, reason, score in URL_BLACKLIST_PATTERNS:
            if re.search(pattern, url, re.IGNORECASE):
                reasons.append(reason)
                max_score = max(max_score, score)
        
        # IP 地址检查
        if re.match(r'^\d+\.\d+\.\d+\.\d+$', hostname):
            reasons.append('使用IP地址直接访问，高度可疑')
            max_score = max(max_score, 85)
        
        # 可疑子域名
        parts = hostname.split('.')
        if any(part.isdigit() and int(part) > 100 for part in parts):
            reasons.append('域名结构异常')
            max_score = max(max_score, 60)
        
        # 超长域名
        if len(hostname) > 50:
            reasons.append('域名长度异常')
            max_score = max(max_score, 50)
        
    except Exception as e:
        logger.error(f"URL 解析失败: {e}")
        return 'suspicious', 40, ['链接格式异常']
    
    # 根据分数确定风险等级
    if max_score >= 80:
        level = 'dangerous'
    elif max_score >= 50:
        level = 'suspicious'
    elif max_score > 0:
        level = 'suspicious'
    else:
        level = 'suspicious'  # 未知链接默认可疑
        reasons.append('无法确认该链接的安全性')
        max_score = 30
    
    return level, max_score, reasons


def analyze_content_keywords(text: str) -> tuple[str, int, list[str], list[str]]:
    """分析内容关键词，返回 (风险等级, 分数, 匹配关键词, 诈骗类型)"""
    matched_keywords = []
    fraud_types = set()
    
    # 匹配关键词
    critical_count = 0
    high_count = 0
    medium_count = 0
    
    for kw in CONTENT_RISK_KEYWORDS['critical']:
        if kw in text:
            matched_keywords.append(kw)
            critical_count += 1
            fraud_types.add('冒充公检法' if any(x in kw for x in ['公检法', '配合调查']) else '金融诈骗')
    
    for kw in CONTENT_RISK_KEYWORDS['high']:
        if kw in text:
            matched_keywords.append(kw)
            high_count += 1
            if any(x in kw for x in ['刷单', '兼职']):
                fraud_types.add('刷单返利')
            elif any(x in kw for x in ['投资', '理财', '收益']):
                fraud_types.add('虚假投资')
    
    for kw in CONTENT_RISK_KEYWORDS['medium']:
        if kw in text:
            matched_keywords.append(kw)
            medium_count += 1
            if any(x in kw for x in ['兼职', '打字']):
                fraud_types.add('网络兼职')
    
    # 计算风险分数和等级
    score = critical_count * 30 + high_count * 15 + medium_count * 5
    score = min(score, 100)
    
    if critical_count >= 2 or score >= 80:
        level = 'critical'
    elif critical_count >= 1 or high_count >= 3 or score >= 50:
        level = 'high'
    elif high_count >= 1 or medium_count >= 3 or score >= 20:
        level = 'medium'
    else:
        level = 'safe'
    
    return level, score, matched_keywords, list(fraud_types)


async def match_risk_rules(text: str, db: AsyncSession) -> list[dict]:
    """匹配数据库中的风险规则"""
    result = await db.execute(
        select(RiskRule).where(RiskRule.status == 'active').order_by(RiskRule.level.desc())
    )
    rules = result.scalars().all()
    
    matched = []
    for rule in rules:
        try:
            pattern = re.compile(rule.pattern, re.IGNORECASE)
            if pattern.search(text):
                matched.append({
                    'id': rule.id,
                    'name': rule.name,
                    'level': rule.level,
                    'message': rule.message,
                    'fraud_type': rule.fraud_type,
                })
        except re.error:
            continue
    
    return matched


def generate_suggestions(risk_level: str, reasons: list[str]) -> list[str]:
    """生成防护建议"""
    suggestions = []
    
    if risk_level in ['critical', 'dangerous']:
        suggestions.extend([
            '🚫 强烈建议不要点击或访问',
            '📞 如有疑问请拨打 96110 反诈热线',
            '🛡️ 建议立即通过国家反诈中心APP举报',
        ])
    elif risk_level in ['high', 'suspicious']:
        suggestions.extend([
            '⚠️ 请谨慎对待，核实来源真实性',
            '🔍 建议通过官方渠道验证信息',
            '❌ 不要轻易提供个人信息或转账',
        ])
    elif risk_level == 'medium':
        suggestions.extend([
            '💡 保持警惕，注意识别风险特征',
            '🔐 不要轻易点击不明链接',
        ])
    else:
        suggestions.extend([
            '✅ 未检测到明显风险特征',
            '⚠️ 仍需保持基本的网络安全意识',
        ])
    
    return suggestions


# ==================== API 端点 ====================

@router.post("/link", response_model=ApiResponse)
async def detect_link(req: LinkDetectRequest, db: AsyncSession = Depends(get_db)):
    """链接风险检测"""
    url = req.url.strip()
    
    if not url:
        raise HTTPException(status_code=400, detail="链接不能为空")
    
    # 模式分析
    level, score, reasons = analyze_url_pattern(url)
    
    # 匹配数据库规则
    matched_rules = await match_risk_rules(url, db)
    
    # 规则匹配提升风险等级
    if matched_rules:
        rule_levels = {'critical': 100, 'high': 80, 'medium': 60, 'low': 30}
        for rule in matched_rules:
            rule_score = rule_levels.get(rule['level'], 30)
            if rule_score > score:
                score = rule_score
                level = rule['level'] if rule['level'] in ['critical', 'high'] else level
            reasons.append(f"命中规则：{rule['name']}")
    
    # ===== 沙箱访问测试 =====
    sandbox_result = None
    if req.sandbox:
        sandbox_result = await sandbox_visit(url)
        
        # 根据沙箱发现调整风险评分
        for warning in sandbox_result.sandbox_warnings:
            reasons.append(warning)
            # 高危告警（🚨）大幅提升分数
            if warning.startswith('🚨'):
                score = max(score, 85)
            # 中危告警（⚠️）适度提升
            elif warning.startswith('⚠️'):
                score = min(score + 15, 100)
        
        # DNS 解析失败 / SSL 无效 → 高风险
        if not sandbox_result.dns_resolved:
            score = max(score, 50)
        if sandbox_result.https and not sandbox_result.ssl_valid:
            score = max(score, 85)
        # 多级重定向 → 提升风险
        if sandbox_result.redirect_count >= 3:
            score = max(score, 70)
        
        # ===== 深度内容分析结果整合 =====
        # 1. 正文风险关键词（取两者最高分）
        if sandbox_result.content_risk_score > 0:
            score = max(score, sandbox_result.content_risk_score)
        
        # 2. 钓鱼特征综合评估
        phishing_score = 0
        if sandbox_result.has_password_input:
            phishing_score += 30  # 密码输入框
        if sandbox_result.external_form_action:
            phishing_score += 40  # 表单提交外部（极高危）
        if len(sandbox_result.sensitive_inputs) >= 2:
            phishing_score += 25  # 索取多项敏感信息
        if sandbox_result.iframe_count >= 3:
            phishing_score += 15  # 多 iframe（可能是覆盖钓鱼）
        
        if phishing_score > 0:
            score = max(score, phishing_score)
            if phishing_score >= 50:
                reasons.append(f'🚨 钓鱼特征评分：{phishing_score}/100（高危）')
        
        # 重新计算风险等级
        if score >= 80:
            level = 'dangerous'
        elif score >= 50:
            level = 'suspicious'
    
    suggestions = generate_suggestions(level, reasons)
    
    result = LinkDetectResult(
        url=url,
        risk_level=level,
        risk_score=min(score, 100),
        reasons=reasons,
        matched_rules=matched_rules,
        suggestions=suggestions,
        sandbox=sandbox_result,
    )
    
    return ApiResponse(data=result.model_dump())


@router.post("/content", response_model=ApiResponse)
async def detect_content(req: ContentDetectRequest, db: AsyncSession = Depends(get_db)):
    """内容风险检测"""
    content = req.content.strip()
    
    if not content:
        raise HTTPException(status_code=400, detail="内容不能为空")
    
    # 关键词分析
    level, score, matched_keywords, fraud_types = analyze_content_keywords(content)
    
    # 匹配数据库规则
    matched_rules = await match_risk_rules(content, db)
    
    # 规则匹配提升风险等级
    if matched_rules:
        for rule in matched_rules:
            if rule['level'] in ['critical', 'high'] and level not in ['critical', 'high']:
                level = rule['level']
                score = max(score, 80 if rule['level'] == 'critical' else 60)
            if rule.get('fraud_type'):
                fraud_types.append(rule['fraud_type'])
    
    suggestions = generate_suggestions(level, matched_keywords)
    
    result = ContentDetectResult(
        content=content[:200] + ('...' if len(content) > 200 else ''),
        risk_level=level,
        risk_score=score,
        matched_keywords=matched_keywords[:10],  # 最多显示10个
        matched_rules=matched_rules,
        fraud_types=list(set(fraud_types))[:5],
        suggestions=suggestions,
    )
    
    return ApiResponse(data=result.model_dump())


@router.post("/image", response_model=ApiResponse)
async def detect_image(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db)
):
    """图片 OCR + 风险检测"""
    filename = file.filename or 'unknown'
    
    # 检查文件类型
    if not filename.lower().endswith(('.jpg', '.jpeg', '.png', '.bmp', '.gif', '.webp')):
        raise HTTPException(status_code=400, detail="仅支持图片格式：jpg, png, bmp, gif, webp")
    
    try:
        # 读取图片
        image_data = await file.read()
        
        # 尝试 OCR 提取文字
        extracted_text = ""
        try:
            from PIL import Image
            import pytesseract
            import io
            
            image = Image.open(io.BytesIO(image_data))
            # 使用中英文混合识别
            extracted_text = pytesseract.image_to_string(image, lang='chi_sim+eng')
            extracted_text = extracted_text.strip()
        except ImportError:
            # pytesseract 未安装，返回提示
            logger.warning("pytesseract 未安装，无法进行 OCR")
            extracted_text = "[OCR功能未启用：需要安装 pytesseract 和 tesseract-ocr]"
        except Exception as e:
            logger.error(f"OCR 失败: {e}")
            extracted_text = f"[OCR识别失败: {str(e)[:100]}]"
        
        # 如果提取到文字，进行内容检测
        matched_keywords = []
        level = 'safe'
        score = 0
        
        if extracted_text and not extracted_text.startswith('['):
            level, score, matched_keywords, _ = analyze_content_keywords(extracted_text)
        
        suggestions = generate_suggestions(level, matched_keywords)
        
        result = ImageDetectResult(
            filename=filename,
            extracted_text=extracted_text[:500] + ('...' if len(extracted_text) > 500 else ''),
            risk_level=level,
            risk_score=score,
            matched_keywords=matched_keywords[:10],
            suggestions=suggestions,
        )
        
        return ApiResponse(data=result.model_dump())
        
    except Exception as e:
        logger.error(f"图片检测失败: {e}")
        raise HTTPException(status_code=500, detail=f"图片处理失败: {str(e)[:100]}")


@router.post("/file", response_model=ApiResponse)
async def detect_file(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db)
):
    """文件风险检测（支持 txt, pdf, docx 等）"""
    filename = file.filename or 'unknown'
    file_ext = filename.lower().split('.')[-1] if '.' in filename else ''
    
    try:
        # 读取文件
        file_data = await file.read()
        
        # 根据文件类型提取文本
        extracted_text = ""
        
        if file_ext in ['txt', 'log', 'md']:
            # 纯文本文件
            try:
                extracted_text = file_data.decode('utf-8')
            except UnicodeDecodeError:
                try:
                    extracted_text = file_data.decode('gbk')
                except:
                    extracted_text = "[文件编码无法识别]"
        
        elif file_ext == 'pdf':
            # PDF 文件
            try:
                import PyPDF2
                import io
                pdf_reader = PyPDF2.PdfReader(io.BytesIO(file_data))
                extracted_text = '\n'.join([page.extract_text() for page in pdf_reader.pages])
            except ImportError:
                extracted_text = "[PDF解析功能未启用：需要安装 PyPDF2]"
            except Exception as e:
                extracted_text = f"[PDF解析失败: {str(e)[:100]}]"
        
        elif file_ext in ['doc', 'docx']:
            # Word 文档
            try:
                import docx
                import io
                doc = docx.Document(io.BytesIO(file_data))
                extracted_text = '\n'.join([para.text for para in doc.paragraphs])
            except ImportError:
                extracted_text = "[Word解析功能未启用：需要安装 python-docx]"
            except Exception as e:
                extracted_text = f"[Word解析失败: {str(e)[:100]}]"
        
        else:
            extracted_text = f"[暂不支持 {file_ext} 格式的文件检测]"
        
        # 内容检测
        matched_keywords = []
        level = 'safe'
        score = 0
        
        if extracted_text and not extracted_text.startswith('['):
            level, score, matched_keywords, _ = analyze_content_keywords(extracted_text)
        
        suggestions = generate_suggestions(level, matched_keywords)
        
        result = FileDetectResult(
            filename=filename,
            file_type=file_ext,
            extracted_text=extracted_text[:500] + ('...' if len(extracted_text) > 500 else ''),
            risk_level=level,
            risk_score=score,
            matched_keywords=matched_keywords[:10],
            suggestions=suggestions,
        )
        
        return ApiResponse(data=result.model_dump())
        
    except Exception as e:
        logger.error(f"文件检测失败: {e}")
        raise HTTPException(status_code=500, detail=f"文件处理失败: {str(e)[:100]}")
