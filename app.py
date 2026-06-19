import streamlit as st
from models import (
    init_db, auto_expire_holdings,
    get_all_accounts, get_account,
    insert_account, update_account, delete_account, count_holdings_for_account,
    get_all_holdings, get_holding,
    insert_holding, update_holding, delete_holding,
    count_dispositions_for_holding, delete_holding_with_dispositions,
    get_exchange_rates, upsert_exchange_rate,
    get_setting, set_setting,
    export_all_data, import_all_data,
    get_dashboard_data,
)
from decimal import Decimal, InvalidOperation
from datetime import date
import json
import pandas as pd

st.set_page_config(page_title="个人资产追踪", layout="wide")
init_db()
auto_expire_holdings()

st.title("个人资产追踪")

CURRENCIES = ["CNY", "GBP", "USD", "EUR"]
HOLDING_TYPES = ["定期理财", "结构性存款", "现金管理"]
RISK_LEVELS = ["PR1", "PR2", "PR3"]
STATUS_LABELS = {"持有中": "🟢", "已到期": "🟠", "提前赎回": "⚪", "已处置": "✅"}

tabs = st.tabs(["总览", "账户", "持仓", "到期日历", "产品目录", "现金流", "设置"])

# ═══════════════════════════════════════════
# 总览
# ═══════════════════════════════════════════
with tabs[0]:
    st.subheader("总资产看板")

    d = get_dashboard_data()

    # missing rates warning
    if d["missing_rates"]:
        st.warning(f"以下汇率未设置：{', '.join(d['missing_rates'])}。外币资产未计入人民币总额。请前往「设置」页填写。")

    # ── 待办横幅 ──
    overdue_count = d["overdue_count"]
    upcoming_count = d["upcoming_count"]
    upcoming_total = d["upcoming_total_cny"]
    if overdue_count > 0 or upcoming_count > 0:
        banner_parts = []
        if overdue_count > 0:
            banner_parts.append(f"🔴 {overdue_count} 笔持仓已逾期未处置")
        if upcoming_count > 0:
            banner_parts.append(f"🟡 未来 7 天内有 {upcoming_count} 笔到期，合计 {upcoming_total:,.2f} 元")
        banner_text = "　|　".join(banner_parts)
        st.warning(banner_text)
    else:
        st.success("暂无待处理的到期持仓")

    # ── 总资产大数字 ──
    total = d["total_cny"]
    free = d["free_cny"]
    locked = d["locked_cny"]
    st.markdown(f"### 总资产（人民币）")
    st.markdown(f"## ¥ {total:,.2f}")

    col_free, col_locked = st.columns(2)
    with col_free:
        pct = f"{float(free / total * 100):.0f}%" if total > 0 else "0%"
        st.metric("🟢 可自由支配", f"¥ {free:,.2f}", delta=pct)
    with col_locked:
        pct = f"{float(locked / total * 100):.0f}%" if total > 0 else "0%"
        st.metric("🔒 已锁定", f"¥ {locked:,.2f}", delta=pct)

    # waterline reminder
    exceed = d["exceed_waterline"]
    if exceed > 0:
        st.info(f"当前活期 {free:,.2f} 元，超出水位线 {exceed:,.2f} 元，可考虑配置。")

    st.divider()

    # ── 平台分布 & 币种分布 ──
    col1, col2 = st.columns(2)
    with col1:
        st.markdown("**按平台分布**")
        if d["by_platform"]:
            platform_sum = sum((p["amount_cny"] for p in d["by_platform"]), Decimal("0"))
            for p in d["by_platform"]:
                amt = p["amount_cny"]
                pct = f"{float(amt / total * 100):.0f}%" if total > 0 else "0%"
                st.text(f"{p['platform']}：¥ {amt:,.2f} ({pct})")
            st.caption(f"分项合计：¥ {platform_sum:,.2f}　{'✅ 与总资产一致' if abs(platform_sum - total) < Decimal('0.01') else '⚠️ 与总资产不一致'}")
        else:
            st.caption("暂无数据")

    with col2:
        st.markdown("**按币种分布**")
        if d["by_currency"]:
            currency_sum = sum((c["amount_cny"] for c in d["by_currency"]), Decimal("0"))
            for c in d["by_currency"]:
                orig = c["amount_orig"]
                cny = c["amount_cny"]
                st.text(f"{c['currency']}：{orig:,.2f}（≈ ¥ {cny:,.2f}）")
            st.caption(f"分项合计：¥ {currency_sum:,.2f}　{'✅ 与总资产一致' if abs(currency_sum - total) < Decimal('0.01') else '⚠️ 与总资产不一致'}")
        else:
            st.caption("暂无数据")

# ═══════════════════════════════════════════
# 账户管理
# ═══════════════════════════════════════════
with tabs[1]:
    st.subheader("账户管理")

    if "acct_form_mode" not in st.session_state:
        st.session_state.acct_form_mode = None
    if "acct_edit_id" not in st.session_state:
        st.session_state.acct_edit_id = None
    if "acct_confirm_del" not in st.session_state:
        st.session_state.acct_confirm_del = None

    ACCOUNT_TYPES = ["银行", "三方支付", "券商"]
    REGIONS = ["境内", "境外"]
    PLATFORMS = [
        "工行", "建行", "农行", "中行", "交行", "招行",
        "浦发", "中信", "兴业", "光大", "民生", "平安", "邮储",
        "微信", "支付宝",
        "HSBC UK", "工行Visa", "苏格兰银行",
        "Barclays", "Lloyds", "NatWest", "HSBC HK", "中银香港",
        "华泰证券", "老虎证券", "富途证券",
    ]

    def show_account_form(mode):
        if mode == "edit" and st.session_state.acct_edit_id:
            acc = get_account(st.session_state.acct_edit_id)
        else:
            acc = None

        with st.form("account_form"):
            st.markdown("**新增账户**" if mode == "add" else "**编辑账户**")
            name = st.text_input("账户名 *", value=acc["name"] if acc else "")

            platform_options = PLATFORMS + ["其他（手动输入）"]
            existing_platform = acc["platform"] if acc else ""
            if existing_platform and existing_platform in PLATFORMS:
                idx_p = PLATFORMS.index(existing_platform)
            else:
                idx_p = len(PLATFORMS)
            platform_select = st.selectbox("平台 *", platform_options, index=idx_p)
            if platform_select == "其他（手动输入）":
                platform_value = st.text_input(
                    "输入平台名称",
                    value=existing_platform if existing_platform not in PLATFORMS else "",
                )
            else:
                platform_value = platform_select

            col1, col2, col3 = st.columns(3)
            with col1:
                idx_t = ACCOUNT_TYPES.index(acc["account_type"]) if acc else 0
                account_type = st.selectbox("账户类型 *", ACCOUNT_TYPES, index=idx_t)
            with col2:
                idx_c = CURRENCIES.index(acc["currency"]) if acc else 0
                currency = st.selectbox("币种 *", CURRENCIES, index=idx_c)
            with col3:
                idx_r = REGIONS.index(acc["region"]) if acc else 0
                region = st.selectbox("境内/境外 *", REGIONS, index=idx_r)
            balance = st.text_input(
                "当前活期余额 *",
                value=acc["balance"] if acc else "0",
                help="仅填该账户的活期余额。微信填零钱，支付宝填余额，零钱通/余额宝作为持仓录入。",
            )

            col_save, col_cancel = st.columns([1, 4])
            with col_save:
                submitted = st.form_submit_button("保存")
            with col_cancel:
                cancelled = st.form_submit_button("取消")

            if submitted:
                errors = []
                if not name.strip():
                    errors.append("账户名不能为空")
                if not platform_value.strip():
                    errors.append("平台不能为空")
                try:
                    d = Decimal(balance)
                    if d < 0:
                        errors.append("余额不能为负数")
                except InvalidOperation:
                    errors.append("余额格式不正确，请输入数字")

                if errors:
                    for e in errors:
                        st.error(e)
                    st.stop()

                if mode == "add":
                    insert_account(name.strip(), platform_value.strip(), account_type, currency, region, balance.strip())
                    st.success(f"已新增账户「{name}」")
                else:
                    update_account(st.session_state.acct_edit_id, name.strip(), platform_value.strip(), account_type, currency, region, balance.strip())
                    st.success(f"已更新账户「{name}」")
                st.session_state.acct_form_mode = None
                st.session_state.acct_edit_id = None
                st.rerun()

            if cancelled:
                st.session_state.acct_form_mode = None
                st.session_state.acct_edit_id = None
                st.rerun()

    def show_delete_confirm(account_id):
        acc = get_account(account_id)
        if not acc:
            st.session_state.acct_confirm_del = None
            st.rerun()
        n = count_holdings_for_account(account_id)
        if n > 0:
            st.error(f"无法删除账户「{acc['name']}」：该账户下有 {n} 笔持仓，请先处理持仓后再删账户。")
            if st.button("知道了", key="ack_del_blocked"):
                st.session_state.acct_confirm_del = None
                st.rerun()
        else:
            st.warning(f"确认删除账户「{acc['name']}」？此操作不可撤销。")
            c1, c2, c3 = st.columns([1, 1, 4])
            if c1.button("确认删除", key="confirm_del_btn"):
                delete_account(account_id)
                st.success(f"已删除账户「{acc['name']}」")
                st.session_state.acct_confirm_del = None
                st.rerun()
            if c2.button("取消", key="cancel_del_btn"):
                st.session_state.acct_confirm_del = None
                st.rerun()

    if st.session_state.acct_form_mode is None:
        if st.button("＋ 新增账户"):
            st.session_state.acct_form_mode = "add"
            st.rerun()

    if st.session_state.acct_form_mode in ("add", "edit"):
        show_account_form(st.session_state.acct_form_mode)

    if st.session_state.acct_confirm_del is not None:
        show_delete_confirm(st.session_state.acct_confirm_del)

    if st.session_state.acct_form_mode is None and st.session_state.acct_confirm_del is None:
        accounts = get_all_accounts()
        if accounts:
            hdr = st.columns([2, 1.5, 1.2, 0.8, 0.8, 1.2, 0.8, 0.8])
            hdr[0].markdown("**账户名**")
            hdr[1].markdown("**平台**")
            hdr[2].markdown("**类型**")
            hdr[3].markdown("**币种**")
            hdr[4].markdown("**地区**")
            hdr[5].markdown("**余额**")
            hdr[6].markdown("**编辑**")
            hdr[7].markdown("**删除**")
            st.divider()
            for acc in accounts:
                row = st.columns([2, 1.5, 1.2, 0.8, 0.8, 1.2, 0.8, 0.8])
                row[0].write(acc["name"])
                row[1].write(acc["platform"])
                row[2].write(acc["account_type"])
                row[3].write(acc["currency"])
                row[4].write(acc["region"])
                row[5].write(acc["balance"])
                if row[6].button("✏️ 编辑", key=f"edit_{acc['id']}"):
                    st.session_state.acct_form_mode = "edit"
                    st.session_state.acct_edit_id = acc["id"]
                    st.rerun()
                if row[7].button("🗑 删除", key=f"del_{acc['id']}"):
                    st.session_state.acct_confirm_del = acc["id"]
                    st.rerun()
        else:
            st.info("暂无账户，点击上方「＋ 新增账户」开始录入")

# ═══════════════════════════════════════════
# 持仓管理
# ═══════════════════════════════════════════
with tabs[2]:
    st.subheader("持仓管理")

    if "hold_form_mode" not in st.session_state:
        st.session_state.hold_form_mode = None  # None | "add" | "edit"
    if "hold_edit_id" not in st.session_state:
        st.session_state.hold_edit_id = None
    if "hold_confirm_del" not in st.session_state:
        st.session_state.hold_confirm_del = None

    def show_holding_form(mode):
        if mode == "edit" and st.session_state.hold_edit_id:
            h = get_holding(st.session_state.hold_edit_id)
        else:
            h = None
        locked = h is not None and h["status"] == "已处置"

        with st.form("holding_form"):
            st.markdown("**新增持仓**" if mode == "add" else "**编辑持仓**")
            if locked:
                st.warning("该持仓已处置，仅可编辑「买入原因」字段，其余字段已锁定。")

            accounts = get_all_accounts()
            account_options = {f"{a['name']} ({a['platform']})": a["id"] for a in accounts}
            if h:
                current_label = next((k for k, v in account_options.items() if v == h["account_id"]), list(account_options.keys())[0])
            else:
                current_label = list(account_options.keys())[0]
            account_label = st.selectbox("所属账户 *", list(account_options.keys()), index=list(account_options.keys()).index(current_label), disabled=locked)
            account_id = account_options[account_label]

            product_name = st.text_input("产品名 *", value=h["product_name"] if h else "", disabled=locked)

            col1, col2 = st.columns(2)
            with col1:
                idx_t = HOLDING_TYPES.index(h["holding_type"]) if h else 0
                holding_type = st.selectbox("持仓类型 *", HOLDING_TYPES, index=idx_t, disabled=locked)
            with col2:
                idx_c = CURRENCIES.index(h["currency"]) if h else 0
                currency = st.selectbox("币种 *", CURRENCIES, index=idx_c, disabled=locked)

            principal = st.text_input("本金 *", value=h["principal"] if h else "", disabled=locked, help="现金管理类填当前余额（≈市值）")

            col_a, col_b = st.columns(2)
            with col_a:
                expected_annual_return = st.text_input(
                    "预期年化 (%) *",
                    value=h["expected_annual_return"] if h and h["expected_annual_return"] else "",
                    disabled=locked,
                    help="定期理财填具体值，结构性存款填中位数，现金管理填最新七日年化。填数字即可，不用加 %。",
                )
            with col_b:
                idx_r = RISK_LEVELS.index(h["risk_level"]) if h and h["risk_level"] else 0
                risk_level = st.selectbox("风险等级", RISK_LEVELS, index=idx_r, disabled=locked)

            st.caption("预期收益区间（仅结构性存款填写，其他类型留空）")
            col_min, col_max = st.columns(2)
            with col_min:
                exp_min = st.text_input("下限 (%)", value=h["expected_return_min"] if h and h["expected_return_min"] else "", disabled=locked)
            with col_max:
                exp_max = st.text_input("上限 (%)", value=h["expected_return_max"] if h and h["expected_return_max"] else "", disabled=locked)

            col_d1, col_d2 = st.columns(2)
            with col_d1:
                start_date = st.date_input("起息日 *", value=date.fromisoformat(h["start_date"]) if h and h["start_date"] else date.today(), disabled=locked)
            with col_d2:
                end_date_val = date.fromisoformat(h["end_date"]) if h and h["end_date"] else None
                end_date = st.date_input("到期日", value=end_date_val, disabled=locked, help="现金管理类留空（无固定到期日）")

            reason = st.text_input("买入原因", value=h["reason"] if h and h["reason"] else "", help="一行文字，如'比同期定期高0.5%，保本'")

            col_save, col_cancel = st.columns([1, 4])
            with col_save:
                submitted = st.form_submit_button("保存")
            with col_cancel:
                cancelled = st.form_submit_button("取消")

            if submitted:
                errors = []
                if not product_name.strip():
                    errors.append("产品名不能为空")
                try:
                    d = Decimal(principal)
                    if d <= 0:
                        errors.append("本金必须大于 0")
                except InvalidOperation:
                    errors.append("本金格式不正确，请输入数字")
                if expected_annual_return.strip():
                    try:
                        Decimal(expected_annual_return)
                    except InvalidOperation:
                        errors.append("预期年化格式不正确")
                if exp_min.strip():
                    try:
                        Decimal(exp_min)
                    except InvalidOperation:
                        errors.append("收益区间下限格式不正确")
                if exp_max.strip():
                    try:
                        Decimal(exp_max)
                    except InvalidOperation:
                        errors.append("收益区间上限格式不正确")

                if errors:
                    for e in errors:
                        st.error(e)
                    st.stop()

                params = {
                    "account_id": account_id,
                    "product_name": product_name.strip(),
                    "holding_type": holding_type,
                    "principal": principal.strip(),
                    "currency": currency,
                    "expected_annual_return": expected_annual_return.strip() or None,
                    "expected_return_min": exp_min.strip() or None,
                    "expected_return_max": exp_max.strip() or None,
                    "start_date": start_date.isoformat(),
                    "end_date": end_date.isoformat() if end_date else None,
                    "reason": reason.strip() or None,
                    "risk_level": risk_level,
                }

                if mode == "add":
                    insert_holding(**params)
                    st.success(f"已新增持仓「{product_name}」")
                else:
                    if locked:
                        update_holding(h["id"], h["account_id"], h["product_name"], h["holding_type"],
                                       h["principal"], h["currency"], h["expected_annual_return"],
                                       h["expected_return_min"], h["expected_return_max"],
                                       h["start_date"], h["end_date"], reason.strip() or None, h["risk_level"])
                        st.success(f"已更新持仓「{product_name}」的买入原因")
                    else:
                        update_holding(h["id"], **params)
                        st.success(f"已更新持仓「{product_name}」")
                st.session_state.hold_form_mode = None
                st.session_state.hold_edit_id = None
                st.rerun()

            if cancelled:
                st.session_state.hold_form_mode = None
                st.session_state.hold_edit_id = None
                st.rerun()

    def show_holding_delete_confirm(holding_id):
        h = get_holding(holding_id)
        if not h:
            st.session_state.hold_confirm_del = None
            st.rerun()
        n = count_dispositions_for_holding(holding_id)
        if n > 0:
            st.warning(f"持仓「{h['product_name']}」已有 {n} 条处置记录。删除持仓将同时删除这些处置记录，确认继续？")
            c1, c2, c3 = st.columns([1, 1, 4])
            if c1.button("确认级联删除", key="confirm_cascade_del"):
                delete_holding_with_dispositions(holding_id)
                st.success(f"已删除持仓「{h['product_name']}」及其 {n} 条处置记录")
                st.session_state.hold_confirm_del = None
                st.rerun()
            if c2.button("取消", key="cancel_cascade_del"):
                st.session_state.hold_confirm_del = None
                st.rerun()
        else:
            st.warning(f"确认删除持仓「{h['product_name']}」？此操作不可撤销。")
            c1, c2, c3 = st.columns([1, 1, 4])
            if c1.button("确认删除", key="confirm_hold_del"):
                delete_holding(holding_id)
                st.success(f"已删除持仓「{h['product_name']}」")
                st.session_state.hold_confirm_del = None
                st.rerun()
            if c2.button("取消", key="cancel_hold_del"):
                st.session_state.hold_confirm_del = None
                st.rerun()

    # main flow
    accounts_exist = len(get_all_accounts()) > 0

    if st.session_state.hold_form_mode is None and st.session_state.hold_confirm_del is None:
        if accounts_exist and st.button("＋ 新增持仓"):
            st.session_state.hold_form_mode = "add"
            st.rerun()

    if st.session_state.hold_form_mode in ("add", "edit"):
        if not get_all_accounts():
            st.error("请先在「账户」标签页创建至少一个账户，再录入持仓。")
            if st.button("返回"):
                st.session_state.hold_form_mode = None
                st.rerun()
        else:
            show_holding_form(st.session_state.hold_form_mode)

    if st.session_state.hold_confirm_del is not None:
        show_holding_delete_confirm(st.session_state.hold_confirm_del)

    if st.session_state.hold_form_mode is None and st.session_state.hold_confirm_del is None:
        if not accounts_exist:
            st.info("请先在「账户」标签页创建账户，再录入持仓。")
        else:
            holdings = get_all_holdings()
            if holdings:
                hdr = st.columns([2, 1.5, 1.2, 0.8, 1, 1.2, 1.2, 0.8, 0.8, 0.8])
                hdr[0].markdown("**产品名**")
                hdr[1].markdown("**账户**")
                hdr[2].markdown("**类型**")
                hdr[3].markdown("**本金**")
                hdr[4].markdown("**币种**")
                hdr[5].markdown("**起息日**")
                hdr[6].markdown("**到期日**")
                hdr[7].markdown("**状态**")
                hdr[8].markdown("**编辑**")
                hdr[9].markdown("**删除**")
                st.divider()
                for h in holdings:
                    status_label = f"{STATUS_LABELS.get(h['status'], '')} {h['status']}"
                    end_date_str = h["end_date"] if h["end_date"] else "—"
                    row = st.columns([2, 1.5, 1.2, 1, 0.8, 1.2, 1.2, 1, 0.8, 0.8])
                    row[0].write(h["product_name"])
                    row[1].write(h["account_name"])
                    row[2].write(h["holding_type"])
                    row[3].write(h["principal"])
                    row[4].write(h["currency"])
                    row[5].write(h["start_date"])
                    row[6].write(end_date_str)
                    row[7].write(status_label)
                    if row[8].button("✏️", key=f"hedit_{h['id']}"):
                        st.session_state.hold_form_mode = "edit"
                        st.session_state.hold_edit_id = h["id"]
                        st.rerun()
                    if row[9].button("🗑", key=f"hdel_{h['id']}"):
                        st.session_state.hold_confirm_del = h["id"]
                        st.rerun()
            else:
                st.info("暂无持仓，点击上方「＋ 新增持仓」开始录入")

# ── 到期日历 ──
with tabs[3]:
    st.subheader("到期日历")

    today = date.today()
    holdings = get_all_holdings()
    dated = [h for h in holdings if h["end_date"]]

    if not dated:
        st.info("暂无有到期日的持仓。现金管理类（零钱通/余额宝）无固定到期日，不在此显示。")
    else:
        overdue = [h for h in dated if h["end_date"] < today.isoformat() and h["status"] == "已到期"]
        upcoming = sorted(
            [h for h in dated if h not in overdue],
            key=lambda h: h["end_date"],
        )

        # ── Overdue section ──
        if overdue:
            st.markdown("### 🔴 已逾期未处置")
            for h in overdue:
                days_overdue = (today - date.fromisoformat(h["end_date"])).days
                st.error(
                    f"**{h['product_name']}**　|　"
                    f"{h['account_name']}　|　"
                    f"本金 {h['principal']} {h['currency']}　|　"
                    f"到期日 {h['end_date']}　|　"
                    f"已逾期 **{days_overdue}** 天未处置"
                )
        else:
            st.success("没有逾期未处置的持仓")

        # ── Upcoming section ──
        if upcoming:
            st.markdown("### 📅 未来到期")
            hdr = st.columns([2.5, 1.5, 1.2, 0.8, 1.2, 1.2, 1])
            hdr[0].markdown("**产品名**")
            hdr[1].markdown("**账户**")
            hdr[2].markdown("**本金**")
            hdr[3].markdown("**币种**")
            hdr[4].markdown("**到期日**")
            hdr[5].markdown("**距到期**")
            hdr[6].markdown("**状态**")
            st.divider()
            for h in upcoming:
                end_d = date.fromisoformat(h["end_date"])
                if end_d < today:
                    days_label = f"—"
                else:
                    days_left = (end_d - today).days
                    if days_left == 0:
                        days_label = "今天到期"
                    elif days_left == 1:
                        days_label = "明天到期"
                    elif days_left <= 7:
                        days_label = f"🟡 {days_left} 天"
                    else:
                        days_label = f"{days_left} 天"

                status_label = f"{STATUS_LABELS.get(h['status'], '')} {h['status']}"
                row = st.columns([2.5, 1.5, 1.2, 0.8, 1.2, 1.2, 1])
                row[0].write(h["product_name"])
                row[1].write(h["account_name"])
                row[2].write(h["principal"])
                row[3].write(h["currency"])
                row[4].write(h["end_date"])
                row[5].write(days_label)
                row[6].write(status_label)
        else:
            st.info("暂无未来到期的持仓")

# ── 产品目录 ──
with tabs[4]:
    st.subheader("产品目录")
    st.info("待实现 — 产品列表、新增、编辑、删除、自动预填")

# ── 现金流 ──
with tabs[5]:
    st.subheader("现金流事件")
    st.info("待实现 — 收入/支出记录、仅展示不参与计算")

# ── 设置 ──
with tabs[6]:
    st.subheader("设置")

    # ── 活期水位线 ──
    st.markdown("### 活期水位线")
    current_waterline = get_setting("waterline", "10000")
    col_wl, col_wl2 = st.columns([2, 4])
    with col_wl:
        waterline = st.text_input("水位线金额 (CNY)", value=current_waterline, help="可自由支配金额超出此值时，首页会提醒")
    with col_wl2:
        if st.button("保存水位线"):
            try:
                d = Decimal(waterline)
                if d < 0:
                    st.error("金额不能为负数")
                else:
                    set_setting("waterline", waterline.strip())
                    st.success(f"水位线已更新为 {waterline} 元")
            except InvalidOperation:
                st.error("请输入有效数字")

    st.divider()

    # ── 汇率 ──
    st.markdown("### 汇率")
    st.caption("各币种兑人民币汇率，用于总资产换算。")

    rates = get_exchange_rates()
    rate_map = {r["currency_pair"]: r for r in rates}

    pairs = [("GBP/CNY", "英镑 → 人民币"), ("USD/CNY", "美元 → 人民币"), ("EUR/CNY", "欧元 → 人民币")]
    new_values = {}
    cols = st.columns(3)
    for i, (pair, label) in enumerate(pairs):
        existing = rate_map.get(pair)
        current_val = existing["rate"] if existing else ""
        updated = existing["updated_date"] if existing else "未设置"
        with cols[i]:
            new_values[pair] = st.text_input(
                f"{label} ({pair})",
                value=current_val,
                key=f"rate_{pair}",
                help=f"上次更新：{updated}",
            )

    if st.button("保存全部汇率"):
        errors = []
        saved = 0
        for pair, label in pairs:
            val = new_values[pair].strip()
            if not val:
                continue
            try:
                d = Decimal(val)
                if d <= 0:
                    errors.append(f"{pair} 汇率必须大于 0")
                else:
                    upsert_exchange_rate(pair, val)
                    saved += 1
            except InvalidOperation:
                errors.append(f"{pair} 格式不正确")
        if errors:
            for e in errors:
                st.error(e)
        if saved > 0:
            st.success(f"已保存 {saved} 组汇率")
            st.rerun()
        elif not errors:
            st.info("未填写任何汇率")

    st.divider()

    # ── 数据导出 ──
    st.markdown("### 数据备份 / 导出")

    col_exp1, col_exp2 = st.columns(2)
    with col_exp1:
        all_data = export_all_data()
        json_str = json.dumps(all_data, ensure_ascii=False, indent=2)
        st.download_button(
            label="导出 JSON（完整备份）",
            data=json_str,
            file_name=f"backup_{date.today().isoformat()}.json",
            mime="application/json",
        )
    with col_exp2:
        rows = []
        for table_name, records in all_data.items():
            for r in records:
                row = {"表": table_name}
                row.update(r)
                rows.append(row)
        if rows:
            df = pd.DataFrame(rows)
            csv_data = df.to_csv(index=False).encode("utf-8-sig")
            st.download_button(
                label="导出 CSV（Excel 查看）",
                data=csv_data,
                file_name=f"backup_{date.today().isoformat()}.csv",
                mime="text/csv",
            )
        else:
            st.caption("暂无数据可导出")

    st.caption("JSON 用于备份恢复；CSV 用于在 Excel 中查看。文件会进浏览器默认下载文件夹，导出后建议手动挪到云盘同步目录。")

    st.divider()

    # ── 数据导入 ──
    st.markdown("### 数据导入")
    st.warning("导入将**全量替换**当前所有数据。建议先导出备份。")

    uploaded_file = st.file_uploader("选择 JSON 备份文件", type=["json"], key="import_file")
    if uploaded_file is not None:
        try:
            import_data = json.loads(uploaded_file.read())
            tables_found = [t for t in import_data if isinstance(import_data[t], list)]
            total_rows = sum(len(import_data[t]) for t in tables_found)
            st.info(f"检测到 {len(tables_found)} 个数据表：{', '.join(tables_found)}，共 {total_rows} 条记录。")

            st.session_state._import_data = import_data

            if "import_confirmed" not in st.session_state:
                st.session_state.import_confirmed = False

            if not st.session_state.import_confirmed:
                c1, c2 = st.columns([1, 4])
                if c1.button("确认导入（覆盖当前数据）"):
                    st.session_state.import_confirmed = True
                    st.rerun()
            else:
                import_all_data(st.session_state._import_data)
                st.success("数据导入完成")
                st.session_state.import_confirmed = False
                st.session_state._import_data = None
                st.rerun()
        except Exception as e:
            st.error(f"导入失败：{e}")
