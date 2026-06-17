"""徽章检查和授予服务"""
import json
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from models.user import User, Badge, UserBadge
from models.interaction import Report
from models.knowledge import Scenario


async def check_and_award_badges(user: User, db: AsyncSession) -> list[dict]:
    """检查用户是否满足新徽章条件并授予"""
    # 获取所有徽章
    badge_result = await db.execute(select(Badge))
    all_badges = badge_result.scalars().all()

    # 获取用户已有徽章
    existing_result = await db.execute(
        select(UserBadge).where(UserBadge.user_id == user.id)
    )
    existing_ids = {ub.badge_id for ub in existing_result.scalars()}

    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    completed_scenarios = json.loads(user.completed_scenarios) if user.completed_scenarios else []
    knowledge_viewed = json.loads(user.knowledge_viewed) if user.knowledge_viewed else []

    # 获取情景模拟总数
    scenario_result = await db.execute(
        select(Scenario).where(Scenario.status == "active")
    )
    total_scenarios = len(scenario_result.scalars().all())

    new_badges = []

    for badge in all_badges:
        if badge.id in existing_ids:
            continue

        should_award = False
        match badge.condition_type:
            case "first_chat":
                should_award = user.chat_messages_count >= 1
            case "first_scenario":
                should_award = len(completed_scenarios) >= 1
            case "all_scenarios":
                should_award = len(completed_scenarios) >= total_scenarios and total_scenarios > 0
            case "first_report":
                should_award = user.reported_items >= 1
            case "knowledge_explorer":
                should_award = len(knowledge_viewed) >= 5
            case "points_100":
                should_award = user.points >= 100
            case "points_500":
                should_award = user.points >= 500
            case "points_1000":
                should_award = user.points >= 1000
            case "points_2000":
                should_award = user.points >= 2000
            case "streak_30":
                should_award = user.streak_days >= 30
            case "streak_100":
                should_award = user.streak_days >= 100
            case "leaderboard_top10":
                # 检查用户是否在积分排行榜前10名
                rank_result = await db.execute(
                    select(func.count())
                    .select_from(User)
                    .where(User.status == "active", User.points > user.points)
                )
                higher_count = rank_result.scalar()
                should_award = higher_count < 10
            case "invite_5":
                should_award = user.invite_count >= 5
            case "invite_20":
                should_award = user.invite_count >= 20

        if should_award:
            user_badge = UserBadge(
                user_id=user.id, badge_id=badge.id, unlocked_at=now_str
            )
            db.add(user_badge)
            existing_ids.add(badge.id)
            new_badges.append({
                "id": badge.id, "name": badge.name, "emoji": badge.emoji,
                "description": badge.description, "unlocked_at": now_str,
            })

    if new_badges:
        await db.commit()

    return new_badges
