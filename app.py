import streamlit as st
from models import (
    init_db, auto_expire_holdings,
    get_all_accounts, get_account,
    insert_account, update_account, delete_account, count_holdings_for_account,
    get_all_holdings, get_holding,
    insert_holding, update_holding, delete_holding,
    count_dispositions_for_holding, delete_holding_with_dispositions,
    get_all_dispositions, get_disposition,
    insert_disposition, update_disposition, delete_disposition,
    get_comparable_products,
    get_exchange_rates, upsert_exchange_rate,
    get_setting, set_setting,
    export_all_data, import_all_data,
    get_dashboard_data,
    get_all_products, get_product,
    insert_product, update_product, delete_product,
    get_all_cashflow_events, insert_cashflow_event,
    update_cashflow_event, delete_cashflow_event,
)
from decimal import Decimal, InvalidOperation
from datetime import date, timedelta
import json
import os
import pandas as pd

st.set_page_config(page_title="个人资产追踪", layout="wide")
init_db()
auto_expire_holdings()

st.title("个人资产追踪")

CURRENCIES = ["CNY", "GBP", "USD", "EUR"]
HOLDING_TYPES = ["定期理财", "结构性存款", "现金管理"]
DISPOSITION_TYPES = ["续投同款", "赎回到活期", "换其他产品", "部分赎回"]
RISK_LEVELS = ["PR1", "PR2", "PR3"]
STATUS_LABELS = {"持有中": "🟢", "已到期": "🟠", "提前赎回": "⚪", "已处置": "✅"}

tabs = st.tabs(["看板", "资产", "日历", "记录", "管理"])

# ═══════════════════════════════════════════
# 看板
# ═══════════════════════════════════════════
with tabs[0]:
    st.subheader("总资产看板")

    d = get_dashboard_data()

    # currency view toggle
    if "currency_view" not in st.session_state:
        st.session_state.currency_view = "cny"
    view = st.radio("计价方式", ["按人民币计价 (¥)", "按各币种原值展示"],
                    index=0 if st.session_state.currency_view == "cny" else 1,
                    horizontal=True, key="currency_view_radio")
    st.session_state.currency_view = "cny" if view == "按人民币计价 (¥)" else "orig"
    show_cny = st.session_state.currency_view == "cny"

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

    if show_cny:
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
    else:
        st.markdown("### 总资产（按币种原值）")
        for c in (d["by_currency"] or []):
            st.markdown(f"**{c['currency']}**　{c['amount_orig']:,.2f}")
        if not d["by_currency"]:
            st.caption("暂无数据")
        st.caption(f"≈ ¥ {total:,.2f}（参考汇率换算）")

    st.divider()

    # ── 平台分布 & 币种分布 ──
    col1, col2 = st.columns(2)
    with col1:
        st.markdown("**按平台分布**")
        if d["by_platform"]:
            platform_sum = sum((p["amount_cny"] for p in d["by_platform"]), Decimal("0"))
            for p in d["by_platform"]:
                amt = p["amount_cny"]
                if show_cny:
                    pct = f"{float(amt / total * 100):.0f}%" if total > 0 else "0%"
                    st.text(f"{p['platform']}：¥ {amt:,.2f} ({pct})")
                else:
                    st.text(f"{p['platform']}：¥ {amt:,.2f}")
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
# 资产
# ═══════════════════════════════════════════
with tabs[1]:
    st.subheader("账户")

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

    if st.session_state.acct_form_mode == "add":
        with st.expander("＋ 新增账户", expanded=True):
            show_account_form("add")
    elif st.session_state.acct_form_mode is None and st.session_state.acct_confirm_del is None:
        with st.expander("＋ 新增账户"):
            show_account_form("add")

    if st.session_state.acct_form_mode == "edit":
        with st.expander("✏️ 编辑账户", expanded=True):
            show_account_form("edit")

    if st.session_state.acct_confirm_del is not None:
        with st.expander("🗑 删除账户", expanded=True):
            show_delete_confirm(st.session_state.acct_confirm_del)

    if st.session_state.acct_form_mode is None and st.session_state.acct_confirm_del is None:
        accounts = get_all_accounts()
        if accounts:
            df_data = []
            for acc in accounts:
                df_data.append({
                    "账户名": acc["name"],
                    "平台": acc["platform"],
                    "类型": acc["account_type"],
                    "币种": acc["currency"],
                    "地区": acc["region"],
                    "活期余额": acc["balance"],
                })
            import pandas as pd
            df = pd.DataFrame(df_data)
            st.dataframe(df, use_container_width=True, hide_index=True)

            # row selection for actions
            opts = [f"{a['name']} | {a['platform']} | {a['account_type']} | {a['currency']} | 余额 {a['balance']}" for a in accounts]
            sel = st.selectbox("选择账户", opts, key="acct_select", label_visibility="collapsed")
            idx = opts.index(sel)
            sel_id = accounts[idx]["id"]
            c1, c2, _ = st.columns([1, 1, 4])
            if c1.button("✏️ 编辑", key="acct_edit_btn"):
                st.session_state.acct_form_mode = "edit"
                st.session_state.acct_edit_id = sel_id
                st.rerun()
            if c2.button("🗑 删除", key="acct_del_btn"):
                st.session_state.acct_confirm_del = sel_id
                st.rerun()
        else:
            st.info("暂无账户，点击上方「＋ 新增账户」开始录入")

    st.divider()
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

        prefill = None
        if mode == "add" and st.session_state.get("prefill_product_id"):
            prefill = get_product(st.session_state.pop("prefill_product_id"))

        def dv(field, fallback=""):
            if h:
                return h.get(field, fallback)
            if prefill:
                return prefill.get(field, fallback)
            return fallback

        locked = h is not None and h["status"] == "已处置"

        with st.form("holding_form"):
            st.markdown("**新增持仓**" if mode == "add" else "**编辑持仓**")
            if prefill:
                st.info(f"基于产品目录「{prefill['name']}」预填关键字段，请确认并补充。")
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

            product_name = st.text_input("产品名 *", value=dv("name", ""), disabled=locked)

            col1, col2 = st.columns(2)
            with col1:
                pref_type = prefill["product_type"] if prefill and prefill["product_type"] != "场外公募基金" else None
                if h:
                    cur_type = h["holding_type"]
                elif pref_type:
                    cur_type = pref_type
                else:
                    cur_type = HOLDING_TYPES[0]
                idx_t = HOLDING_TYPES.index(cur_type) if cur_type in HOLDING_TYPES else 0
                holding_type = st.selectbox("持仓类型 *", HOLDING_TYPES, index=idx_t, disabled=locked)
            with col2:
                idx_c = CURRENCIES.index(h["currency"]) if h else 0
                currency = st.selectbox("币种 *", CURRENCIES, index=idx_c, disabled=locked)

            principal = st.text_input("本金 *", value=dv("principal"), disabled=locked, help="现金管理类填当前余额（≈市值）")

            col_a, col_b = st.columns(2)
            with col_a:
                expected_annual_return = st.text_input(
                    "预期年化 (%) *",
                    value=dv("expected_annual_return"),
                    disabled=locked,
                    help="定期理财填具体值，结构性存款填中位数，现金管理填最新七日年化。填数字即可，不用加 %。",
                )
            with col_b:
                pref_risk = prefill["risk_level"] if prefill else None
                if h and h["risk_level"]:
                    cur_risk = h["risk_level"]
                elif pref_risk:
                    cur_risk = pref_risk
                else:
                    cur_risk = RISK_LEVELS[0]
                idx_r = RISK_LEVELS.index(cur_risk)
                risk_level = st.selectbox("风险等级", RISK_LEVELS, index=idx_r, disabled=locked)

            st.caption("预期收益区间（仅结构性存款填写，其他类型留空）")
            col_min, col_max = st.columns(2)
            with col_min:
                exp_min = st.text_input("下限 (%)", value=dv("expected_return_min"), disabled=locked)
            with col_max:
                exp_max = st.text_input("上限 (%)", value=dv("expected_return_max"), disabled=locked)

            col_d1, col_d2 = st.columns(2)
            with col_d1:
                start_date = st.date_input("起息日 *", value=date.fromisoformat(h["start_date"]) if h and h["start_date"] else date.today(), disabled=locked)
            with col_d2:
                if h and h["end_date"]:
                    end_date_val = date.fromisoformat(h["end_date"])
                elif prefill:
                    end_date_val = start_date + timedelta(days=prefill["term_days"])
                else:
                    end_date_val = None
                end_date = st.date_input("到期日", value=end_date_val, disabled=locked, help="现金管理类留空（无固定到期日）")

            reason = st.text_input("买入原因", value=dv("reason", ""), help="一行文字，如'比同期定期高0.5%，保本'")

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

    # Add form: collapsed expander (only when accounts exist)
    if st.session_state.hold_form_mode == "add":
        if not get_all_accounts():
            st.error("请先在「账户」标签页创建至少一个账户，再录入持仓。")
            if st.button("返回"):
                st.session_state.hold_form_mode = None
                st.rerun()
        else:
            with st.expander("＋ 新增持仓", expanded=True):
                show_holding_form("add")
    elif st.session_state.hold_form_mode is None and st.session_state.hold_confirm_del is None and accounts_exist:
        with st.expander("＋ 新增持仓"):
            show_holding_form("add")

    # Edit form: expanded when triggered
    if st.session_state.hold_form_mode == "edit":
        with st.expander("✏️ 编辑持仓", expanded=True):
            show_holding_form("edit")

    if st.session_state.hold_confirm_del is not None:
        with st.expander("🗑 删除持仓", expanded=True):
            show_holding_delete_confirm(st.session_state.hold_confirm_del)

    if st.session_state.hold_form_mode is None and st.session_state.hold_confirm_del is None:
        if not accounts_exist:
            st.info("请先在「账户」标签页创建账户，再录入持仓。")
        else:
            holdings = get_all_holdings()
            if holdings:
                df_data = []
                for h in holdings:
                    end_date_str = h["end_date"] if h["end_date"] else "—"
                    df_data.append({
                        "产品名": h["product_name"],
                        "账户": h["account_name"],
                        "类型": h["holding_type"],
                        "本金": h["principal"],
                        "币种": h["currency"],
                        "起息日": h["start_date"],
                        "到期日": end_date_str,
                        "状态": f"{STATUS_LABELS.get(h['status'], '')} {h['status']}",
                    })
                import pandas as pd
                df = pd.DataFrame(df_data)
                st.dataframe(df, use_container_width=True, hide_index=True)

                # row selection for actions
                opts = []
                for h in holdings:
                    status_emoji = STATUS_LABELS.get(h["status"], "")
                    end_date_str = h["end_date"] if h["end_date"] else "—"
                    opts.append(f"{h['product_name']} | {h['account_name']} | {h['holding_type']} | {h['principal']} {h['currency']} | 到期 {end_date_str} | {status_emoji}{h['status']}")
                sel = st.selectbox("选择持仓", opts, key="hold_select", label_visibility="collapsed")
                idx = opts.index(sel)
                sel_h = holdings[idx]
                sel_id = sel_h["id"]
                can_disp = sel_h["status"] in ("已到期", "提前赎回")
                c1, c2, c3, _ = st.columns([1, 1, 1, 3])
                if c1.button("✏️ 编辑", key="hold_edit_btn"):
                    st.session_state.hold_form_mode = "edit"
                    st.session_state.hold_edit_id = sel_id
                    st.rerun()
                if c2.button("💰 处置" if can_disp else "💰 处置", key="hold_disp_btn", disabled=not can_disp, help="处置该持仓" if can_disp else "仅已到期/提前赎回可处置"):
                    st.session_state.disp_prefill_holding = sel_id
                    st.session_state.disp_form_mode = "add"
                    st.session_state.disp_trigger_tab = "holdings"
                    st.rerun()
                if c3.button("🗑 删除", key="hold_del_btn"):
                    st.session_state.hold_confirm_del = sel_id
                    st.rerun()
            else:
                st.info("暂无持仓，点击上方「＋ 新增持仓」开始录入")

    # inline disposition form for 持仓 tab
    if st.session_state.get("disp_form_mode") == "add" and st.session_state.get("disp_prefill_holding") and st.session_state.get("disp_trigger_tab") == "holdings":
        h = get_holding(st.session_state.disp_prefill_holding)
        if h and h["status"] in ("已到期", "提前赎回"):
            st.divider()
            with st.expander("💰 处置持仓", expanded=True):
                st.info(f"**{h['product_name']}**　|　本金 {h['principal']} {h['currency']}　|　预期年化 {h['expected_annual_return'] or '—'}%　|　起息 {h['start_date']}　|　到期 {h['end_date'] or '—'}")
                with st.form("hold_inline_disp_form"):
                    dt = st.selectbox("处置方式 *", DISPOSITION_TYPES, key="hold_inline_dt")
                    ra = None
                    if dt == "部分赎回":
                        ra = st.text_input("本次赎回金额 *", key="hold_inline_ra")
                    col_a, col_b = st.columns(2)
                    with col_a:
                        aa = st.text_input("实际到手金额 *", key="hold_inline_aa")
                    with col_b:
                        dd = st.date_input("处置日期 *", value=date.today(), key="hold_inline_dd")
                    nt = st.text_input("备注", key="hold_inline_nt")
                    c_save, c_cancel = st.columns([1, 4])
                    with c_save:
                        sub = st.form_submit_button("保存处置")
                    with c_cancel:
                        canc = st.form_submit_button("取消")
                    if sub:
                        errs = []
                        if not aa.strip():
                            errs.append("实际到手金额不能为空")
                        else:
                            try:
                                Decimal(aa)
                            except InvalidOperation:
                                errs.append("实际到手金额格式不正确")
                        if dt == "部分赎回":
                            if not ra or not ra.strip():
                                errs.append("部分赎回需填写本次赎回金额")
                            else:
                                try:
                                    Decimal(ra)
                                except InvalidOperation:
                                    errs.append("赎回金额格式不正确")
                        if errs:
                            for e in errs:
                                st.error(e)
                            st.stop()
                        try:
                            insert_disposition(st.session_state.disp_prefill_holding, dt, aa.strip(), nt, dd.isoformat(), redeem_amount=ra.strip() if ra else None)
                            st.success("处置完成，收益已自动计算。")
                        except ValueError as e:
                            st.error(str(e))
                            st.stop()
                        st.session_state.disp_prefill_holding = None
                        st.session_state.disp_form_mode = None
                        st.session_state.disp_trigger_tab = None
                        st.rerun()
                    if canc:
                        st.session_state.disp_prefill_holding = None
                        st.session_state.disp_form_mode = None
                        st.session_state.disp_trigger_tab = None
                        st.rerun()

# ── 日历 ──
with tabs[2]:
    st.subheader("到期日历")

    today = date.today()
    holdings = get_all_holdings()
    dated = [h for h in holdings if h["end_date"]]
    if "cal_compare_for" not in st.session_state:
        st.session_state.cal_compare_for = None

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
                c_err, c_btn, c_comp = st.columns([5, 1, 1.3])
                with c_err:
                    st.error(
                        f"**{h['product_name']}**　|　"
                        f"{h['account_name']}　|　"
                        f"本金 {h['principal']} {h['currency']}　|　"
                        f"到期日 {h['end_date']}　|　"
                        f"已逾期 **{days_overdue}** 天未处置"
                    )
                with c_btn:
                    if st.button("💰 处置", key=f"cal_disp_{h['id']}"):
                        st.session_state.disp_prefill_holding = h["id"]
                        st.session_state.disp_form_mode = "add"
                        st.session_state.disp_trigger_tab = "calendar"
                        st.rerun()
                with c_comp:
                    if st.button("🔍 对比产品", key=f"cal_cmp_{h['id']}"):
                        st.session_state.cal_compare_for = h["id"]
                        st.rerun()
        else:
            st.success("没有逾期未处置的持仓")

        # ── Product comparison section ──
        if st.session_state.cal_compare_for:
            st.divider()
            compare_h = get_holding(st.session_state.cal_compare_for)
            if compare_h:
                st.markdown(f"### 🔍 可替换产品对比 — 「{compare_h['product_name']}」")
                st.caption(f"当前：期限 {(date.fromisoformat(compare_h['end_date']) - date.fromisoformat(compare_h['start_date'])).days} 天　|　预期年化 {compare_h['expected_annual_return'] or '—'}%　|　风险 {compare_h['risk_level'] or '—'}")
                comparable = get_comparable_products(st.session_state.cal_compare_for)
                if comparable:
                    cdf_data = []
                    for p in comparable:
                        cdf_data.append({
                            "产品名": p["name"],
                            "发行方": p["issuer"],
                            "期限": f"{p['term_days']}天",
                            "预期年化": p["expected_annual_return"] or "—",
                            "保本": "✅" if p["capital_protected"] else "—",
                            "风险": p["risk_level"],
                        })
                    cdf = pd.DataFrame(cdf_data)
                    st.dataframe(cdf, use_container_width=True, hide_index=True)

                    copts = [f"{p['name']} | {p['issuer']} | {p['term_days']}天 | {p['expected_annual_return'] or '—'}%" for p in comparable]
                    csel = st.selectbox("选择产品", copts, key="cal_cmp_select", label_visibility="collapsed")
                    cidx = copts.index(csel)
                    sel_p = comparable[cidx]
                    if st.button(f"创建持仓「{sel_p['name']}」", key="cal_cmp_create_btn"):
                        st.session_state.hold_form_mode = "add"
                        st.session_state.hold_edit_id = None
                        st.session_state.prefill_product_id = sel_p["id"]
                        st.session_state.cal_compare_for = None
                        st.success(f"已预填产品「{sel_p['name']}」，请切换到「持仓」标签页完成录入。")
                        st.rerun()
                else:
                    st.info("产品目录中暂无符合条件的可替换产品。条件：期限相差 ≤ 30 天 + 风险等级相同或更低 + 仍可购买。")
                if st.button("关闭对比", key="cal_close_cmp"):
                    st.session_state.cal_compare_for = None
                    st.rerun()

        # ── Upcoming section ──
        if upcoming:
            st.markdown("### 📅 未来到期")
            df_data = []
            for h in upcoming:
                end_d = date.fromisoformat(h["end_date"])
                if end_d < today:
                    days_label = "—"
                else:
                    days_left = (end_d - today).days
                    if days_left == 0:
                        days_label = "今天到期"
                    elif days_left == 1:
                        days_label = "明天到期"
                    elif days_left <= 7:
                        days_label = f"🟡 {days_left}天"
                    else:
                        days_label = f"{days_left}天"
                df_data.append({
                    "产品名": h["product_name"],
                    "账户": h["account_name"],
                    "本金": h["principal"],
                    "币种": h["currency"],
                    "到期日": h["end_date"],
                    "距到期": days_label,
                    "状态": f"{STATUS_LABELS.get(h['status'], '')} {h['status']}",
                })
            import pandas as pd
            df = pd.DataFrame(df_data)
            st.dataframe(df, use_container_width=True, hide_index=True)

            opts = []
            for h in upcoming:
                end_d = date.fromisoformat(h["end_date"])
                days_left = (end_d - today).days
                opts.append(f"{'🟡' if 0 <= days_left <= 7 else '  '} {h['product_name']} | {h['account_name']} | {h['principal']} {h['currency']} | {h['end_date']} | {days_left}天")
            sel = st.selectbox("选择到期项", opts, key="cal_up_select", label_visibility="collapsed")
            idx = opts.index(sel)
            sel_h = upcoming[idx]
            sel_id = sel_h["id"]
            can_disp = sel_h["status"] in ("已到期", "提前赎回")
            c1, c2, _ = st.columns([1, 1, 4])
            if c1.button("💰 处置" if can_disp else "💰 处置", key="cal_up_disp_btn", disabled=not can_disp):
                st.session_state.disp_prefill_holding = sel_id
                st.session_state.disp_form_mode = "add"
                st.session_state.disp_trigger_tab = "calendar"
                st.rerun()
            if c2.button("🔍 对比产品", key="cal_up_cmp_btn"):
                st.session_state.cal_compare_for = sel_id
                st.rerun()
        else:
            st.info("暂无未来到期的持仓")

    # inline disposition form for calendar tab
    if st.session_state.get("disp_form_mode") == "add" and st.session_state.get("disp_prefill_holding") and st.session_state.get("disp_trigger_tab") == "calendar":
        h = get_holding(st.session_state.disp_prefill_holding)
        if h and h["status"] in ("已到期", "提前赎回"):
            st.divider()
            with st.expander("💰 处置持仓", expanded=True):
                st.info(f"**{h['product_name']}**　|　本金 {h['principal']} {h['currency']}　|　预期年化 {h['expected_annual_return'] or '—'}%　|　起息 {h['start_date']}　|　到期 {h['end_date'] or '—'}")
                with st.form("cal_inline_disp_form"):
                    dt = st.selectbox("处置方式 *", DISPOSITION_TYPES, key="cal_inline_dt")
                    ra = None
                    if dt == "部分赎回":
                        ra = st.text_input("本次赎回金额 *", key="cal_inline_ra")
                    col_a, col_b = st.columns(2)
                    with col_a:
                        aa = st.text_input("实际到手金额 *", key="cal_inline_aa")
                    with col_b:
                        dd = st.date_input("处置日期 *", value=date.today(), key="cal_inline_dd")
                    nt = st.text_input("备注", key="cal_inline_nt")
                    c_save, c_cancel = st.columns([1, 4])
                    with c_save:
                        sub = st.form_submit_button("保存处置")
                    with c_cancel:
                        canc = st.form_submit_button("取消")
                    if sub:
                        errs = []
                        if not aa.strip():
                            errs.append("实际到手金额不能为空")
                        else:
                            try:
                                Decimal(aa)
                            except InvalidOperation:
                                errs.append("实际到手金额格式不正确")
                        if dt == "部分赎回":
                            if not ra or not ra.strip():
                                errs.append("部分赎回需填写本次赎回金额")
                            else:
                                try:
                                    Decimal(ra)
                                except InvalidOperation:
                                    errs.append("赎回金额格式不正确")
                        if errs:
                            for e in errs:
                                st.error(e)
                            st.stop()
                        try:
                            insert_disposition(st.session_state.disp_prefill_holding, dt, aa.strip(), nt, dd.isoformat(), redeem_amount=ra.strip() if ra else None)
                            st.success("处置完成，收益已自动计算。")
                        except ValueError as e:
                            st.error(str(e))
                            st.stop()
                        st.session_state.disp_prefill_holding = None
                        st.session_state.disp_form_mode = None
                        st.session_state.disp_trigger_tab = None
                        st.rerun()
                    if canc:
                        st.session_state.disp_prefill_holding = None
                        st.session_state.disp_form_mode = None
                        st.session_state.disp_trigger_tab = None
                        st.rerun()

# ── 记录 ──
with tabs[3]:
    st.subheader("处置记录")

    if "disp_form_mode" not in st.session_state:
        st.session_state.disp_form_mode = None
    if "disp_edit_id" not in st.session_state:
        st.session_state.disp_edit_id = None
    if "disp_confirm_del" not in st.session_state:
        st.session_state.disp_confirm_del = None
    if "disp_prefill_holding" not in st.session_state:
        st.session_state.disp_prefill_holding = None
    if "disp_trigger_tab" not in st.session_state:
        st.session_state.disp_trigger_tab = None  # "holdings" | "calendar" | "disposition"

    def show_disposition_form(mode):
        if mode == "edit" and st.session_state.disp_edit_id:
            d = get_disposition(st.session_state.disp_edit_id)
        else:
            d = None
        prefill_id = st.session_state.get("disp_prefill_holding")
        if d:
            h = get_holding(d["holding_id"])
        elif prefill_id:
            h = get_holding(prefill_id)
        else:
            h = None

        with st.form("disposition_form"):
            st.markdown("**新增处置**" if mode == "add" else "**编辑处置**")
            if h and mode == "add":
                st.info(f"处置持仓：**{h['product_name']}**　|　本金 {h['principal']} {h['currency']}　|　预期年化 {h['expected_annual_return'] or '—'}%　|　起息 {h['start_date']}")

            holdings = get_all_holdings()
            eligible = [h_ for h_ in holdings if h_["status"] != "已处置"]
            holding_options = {f"{h_['product_name']} ({h_['account_name']}, {h_['principal']} {h_['currency']})": h_["id"] for h_ in eligible}
            if not holding_options:
                st.error("暂无可处置的持仓")
                st.stop()

            if mode == "add" and prefill_id:
                current_key = next((k for k, v in holding_options.items() if v == prefill_id), list(holding_options.keys())[0])
            elif d:
                current_key = next((k for k, v in holding_options.items() if v == d["holding_id"]), list(holding_options.keys())[0])
            else:
                current_key = list(holding_options.keys())[0]
            holding_label = st.selectbox("关联持仓 *", list(holding_options.keys()), index=list(holding_options.keys()).index(current_key))
            holding_id = holding_options[holding_label]

            idx_dt = DISPOSITION_TYPES.index(d["disposition_type"]) if d else 0
            disposition_type = st.selectbox("处置方式 *", DISPOSITION_TYPES, index=idx_dt)

            redeem_amount = None
            if disposition_type == "部分赎回":
                redeem_amount = st.text_input("本次赎回金额 *", value=d["redeem_amount"] if d else "", help="从该持仓本金中赎回的金额")

            col1, col2 = st.columns(2)
            with col1:
                actual_amount = st.text_input("实际到手金额 *", value=d["actual_amount"] if d else "", help="赎回实际拿到的总金额（含收益）")
            with col2:
                disp_date = st.date_input("处置日期 *", value=date.fromisoformat(d["disposition_date"]) if (d and d.get("disposition_date")) else date.today())

            notes = st.text_input("备注", value=d["notes"] if (d and d.get("notes")) else "", help="如'当时觉得利率要降所以锁了长期，结果猜对了'")

            col_save, col_cancel = st.columns([1, 4])
            with col_save:
                submitted = st.form_submit_button("保存")
            with col_cancel:
                cancelled = st.form_submit_button("取消")

            if submitted:
                errors = []
                if not actual_amount.strip():
                    errors.append("实际到手金额不能为空")
                else:
                    try:
                        Decimal(actual_amount)
                    except InvalidOperation:
                        errors.append("实际到手金额格式不正确")
                if disposition_type == "部分赎回":
                    if not redeem_amount or not redeem_amount.strip():
                        errors.append("部分赎回需填写本次赎回金额")
                    else:
                        try:
                            Decimal(redeem_amount)
                        except InvalidOperation:
                            errors.append("赎回金额格式不正确")
                if errors:
                    for e in errors:
                        st.error(e)
                    st.stop()

                try:
                    if mode == "add":
                        insert_disposition(holding_id, disposition_type, actual_amount.strip(), notes, disp_date.isoformat(), redeem_amount=redeem_amount.strip() if redeem_amount else None)
                        st.success("处置记录已保存，收益已自动计算。")
                    else:
                        update_disposition(st.session_state.disp_edit_id, disposition_type, actual_amount.strip(), notes, disp_date.isoformat(), redeem_amount=redeem_amount.strip() if redeem_amount else None)
                        st.success("处置记录已更新。")
                except ValueError as e:
                    st.error(str(e))
                    st.stop()
                st.session_state.disp_form_mode = None
                st.session_state.disp_edit_id = None
                st.session_state.disp_prefill_holding = None
                st.session_state.disp_trigger_tab = None
                st.rerun()

            if cancelled:
                st.session_state.disp_form_mode = None
                st.session_state.disp_edit_id = None
                st.session_state.disp_prefill_holding = None
                st.session_state.disp_trigger_tab = None
                st.rerun()

    def show_disp_delete(disp_id):
        d = get_disposition(disp_id)
        if not d:
            st.session_state.disp_confirm_del = None
            st.rerun()
        st.warning(f"确认删除「{d['product_name']}」的处置记录？")
        c1, c2, c3 = st.columns([1, 1, 4])
        if c1.button("确认删除", key="confirm_disp_del"):
            delete_disposition(disp_id)
            st.success("已删除处置记录")
            st.session_state.disp_confirm_del = None
            st.rerun()
        if c2.button("取消", key="cancel_disp_del"):
            st.session_state.disp_confirm_del = None
            st.rerun()

    # prefill from other tabs
    if st.session_state.get("disp_prefill_holding") and st.session_state.disp_form_mode is None:
        st.session_state.disp_form_mode = "add"
        st.rerun()

    eligible_count = sum(1 for h_ in get_all_holdings() if h_["status"] != "已处置")

    # Add form: collapsed expander (only when eligible holdings exist)
    if st.session_state.disp_form_mode == "add":
        with st.expander("＋ 新增处置", expanded=True):
            show_disposition_form("add")
    elif st.session_state.disp_form_mode is None and st.session_state.disp_confirm_del is None and eligible_count > 0:
        with st.expander("＋ 新增处置"):
            show_disposition_form("add")

    # Edit form: expanded when triggered
    if st.session_state.disp_form_mode == "edit":
        with st.expander("✏️ 编辑处置", expanded=True):
            show_disposition_form("edit")

    if st.session_state.disp_confirm_del is not None:
        with st.expander("🗑 删除处置记录", expanded=True):
            show_disp_delete(st.session_state.disp_confirm_del)

    if st.session_state.disp_form_mode is None and st.session_state.disp_confirm_del is None:
        dispositions = get_all_dispositions()
        if dispositions:
            df_data = []
            for d in dispositions:
                dev = d["deviation"]
                if dev is not None:
                    dev_f = float(dev)
                    dev_disp = f"{'+' if dev_f > 0 else ''}{dev_f:.2f}%"
                else:
                    dev_disp = "—"
                ar = d["actual_annual_return"]
                return_str = f"{float(ar):.2f}%" if ar else "—"
                df_data.append({
                    "产品名": d["product_name"],
                    "处置方式": d["disposition_type"],
                    "本金": d.get("principal", "—"),
                    "到手金额": d["actual_amount"],
                    "实际年化": return_str,
                    "偏离": dev_disp,
                    "日期": d["disposition_date"],
                    "备注": d["notes"] or "",
                })
            import pandas as pd
            df = pd.DataFrame(df_data)
            st.dataframe(df, use_container_width=True, hide_index=True)

            opts = []
            for d in dispositions:
                dev = d["deviation"]
                dev_tag = ""
                if dev is not None:
                    dev_tag = f" | {'🟢' if float(dev) >= 0 else '🔴'}{float(dev):+.2f}%"
                opts.append(f"{d['product_name']} | {d['disposition_type']} | 到手 {d['actual_amount']}{dev_tag} | {d['disposition_date']}")
            sel = st.selectbox("选择处置记录", opts, key="disp_select", label_visibility="collapsed")
            idx = opts.index(sel)
            sel_id = dispositions[idx]["id"]
            c1, c2, _ = st.columns([1, 1, 4])
            if c1.button("✏️ 编辑", key="disp_edit_btn"):
                st.session_state.disp_form_mode = "edit"
                st.session_state.disp_edit_id = sel_id
                st.rerun()
            if c2.button("🗑 删除", key="disp_del_btn"):
                st.session_state.disp_confirm_del = sel_id
                st.rerun()
        else:
            st.info("暂无处置记录。当持仓到期或提前赎回后，在此录入处置结果。")

# ── 管理（产品目录）──
with tabs[4]:
    st.subheader("产品目录")

    if "prod_form_mode" not in st.session_state:
        st.session_state.prod_form_mode = None
    if "prod_edit_id" not in st.session_state:
        st.session_state.prod_edit_id = None
    if "prod_confirm_del" not in st.session_state:
        st.session_state.prod_confirm_del = None

    PRODUCT_TYPES = HOLDING_TYPES + ["场外公募基金"]
    CAPITAL_OPTIONS = ["是", "否"]

    def show_product_form(mode):
        if mode == "edit" and st.session_state.prod_edit_id:
            p = get_product(st.session_state.prod_edit_id)
        else:
            p = None

        with st.form("product_form"):
            st.markdown("**新增产品**" if mode == "add" else "**编辑产品**")
            name = st.text_input("产品名 *", value=p["name"] if p else "")

            issuer_options = PLATFORMS + ["其他（手动输入）"]
            existing_issuer = p["issuer"] if p else ""
            if existing_issuer and existing_issuer in PLATFORMS:
                idx_i = PLATFORMS.index(existing_issuer)
            else:
                idx_i = len(PLATFORMS)
            issuer_select = st.selectbox("发行方/平台 *", issuer_options, index=idx_i)
            if issuer_select == "其他（手动输入）":
                issuer_value = st.text_input("输入发行方名称", value=existing_issuer if existing_issuer not in PLATFORMS else "")
            else:
                issuer_value = issuer_select

            col1, col2, col3 = st.columns(3)
            with col1:
                idx_t = PRODUCT_TYPES.index(p["product_type"]) if p else 0
                product_type = st.selectbox("产品类型 *", PRODUCT_TYPES, index=idx_t)
            with col2:
                idx_r = RISK_LEVELS.index(p["risk_level"]) if p else 0
                risk_level = st.selectbox("风险等级 *", RISK_LEVELS, index=idx_r)
            with col3:
                term_days = st.number_input("期限（天）*", min_value=1, max_value=3650, value=p["term_days"] if p else 365)

            col_a, col_b, col_c = st.columns(3)
            with col_a:
                expected_annual_return = st.text_input("预期年化 (%)", value=p["expected_annual_return"] if p and p["expected_annual_return"] else "", help="填数字即可，不用加 %")
            with col_b:
                capital_protected = st.selectbox("保本 *", CAPITAL_OPTIONS, index=0 if (p and p["capital_protected"]) else 1)
            with col_c:
                still_available = st.selectbox("是否仍可购买 *", CAPITAL_OPTIONS, index=0 if (p and p["still_available"]) else 1)

            st.caption("预期收益区间（仅结构性存款填写，其他类型留空）")
            col_min, col_max = st.columns(2)
            with col_min:
                exp_min = st.text_input("下限 (%)", value=p["expected_return_min"] if p and p["expected_return_min"] else "")
            with col_max:
                exp_max = st.text_input("上限 (%)", value=p["expected_return_max"] if p and p["expected_return_max"] else "")

            col_m1, col_m2 = st.columns(2)
            with col_m1:
                min_purchase = st.text_input("起购金额", value=p["min_purchase"] if p and p["min_purchase"] else "", help="如 10000")
            with col_m2:
                entry_date = st.date_input("数据录入日期 *", value=date.fromisoformat(p["entry_date"]) if p and p["entry_date"] else date.today())

            col_save, col_cancel = st.columns([1, 4])
            with col_save:
                submitted = st.form_submit_button("保存")
            with col_cancel:
                cancelled = st.form_submit_button("取消")

            if submitted:
                errors = []
                if not name.strip():
                    errors.append("产品名不能为空")
                if not issuer_value.strip():
                    errors.append("发行方不能为空")
                if expected_annual_return.strip():
                    try:
                        Decimal(expected_annual_return)
                    except InvalidOperation:
                        errors.append("预期年化格式不正确")
                if errors:
                    for e in errors:
                        st.error(e)
                    st.stop()

                params = {
                    "name": name.strip(),
                    "issuer": issuer_value.strip(),
                    "product_type": product_type,
                    "risk_level": risk_level,
                    "term_days": term_days,
                    "expected_annual_return": expected_annual_return.strip() or None,
                    "expected_return_min": exp_min.strip() or None,
                    "expected_return_max": exp_max.strip() or None,
                    "capital_protected": 1 if capital_protected == "是" else 0,
                    "min_purchase": min_purchase.strip() or None,
                    "entry_date": entry_date.isoformat(),
                    "still_available": 1 if still_available == "是" else 0,
                }

                if mode == "add":
                    insert_product(**params)
                    st.success(f"已新增产品「{name}」")
                else:
                    update_product(st.session_state.prod_edit_id, **params)
                    st.success(f"已更新产品「{name}」")
                st.session_state.prod_form_mode = None
                st.session_state.prod_edit_id = None
                st.rerun()

            if cancelled:
                st.session_state.prod_form_mode = None
                st.session_state.prod_edit_id = None
                st.rerun()

    def show_product_delete(prod_id):
        p = get_product(prod_id)
        if not p:
            st.session_state.prod_confirm_del = None
            st.rerun()
        st.warning(f"确认删除产品「{p['name']}」？")
        st.caption("已创建的持仓不受影响（相关字段在创建时已复制到持仓）。")
        c1, c2, c3 = st.columns([1, 1, 4])
        if c1.button("确认删除", key="confirm_prod_del"):
            delete_product(prod_id)
            st.success(f"已删除产品「{p['name']}」")
            st.session_state.prod_confirm_del = None
            st.rerun()
        if c2.button("取消", key="cancel_prod_del"):
            st.session_state.prod_confirm_del = None
            st.rerun()

    # main flow
    # Add form: collapsed expander
    if st.session_state.prod_form_mode == "add":
        with st.expander("＋ 新增产品", expanded=True):
            show_product_form("add")
    elif st.session_state.prod_form_mode is None and st.session_state.prod_confirm_del is None:
        with st.expander("＋ 新增产品"):
            show_product_form("add")

    # Edit form: expanded when triggered
    if st.session_state.prod_form_mode == "edit":
        with st.expander("✏️ 编辑产品", expanded=True):
            show_product_form("edit")

    if st.session_state.prod_confirm_del is not None:
        with st.expander("🗑 删除产品", expanded=True):
            show_product_delete(st.session_state.prod_confirm_del)

    if st.session_state.prod_form_mode is None and st.session_state.prod_confirm_del is None:
        # filters
        products = get_all_products()
        if products:
            cf1, cf2, cf3 = st.columns(3)
            with cf1:
                type_filter = st.selectbox("类型筛选", ["全部"] + PRODUCT_TYPES, key="prod_type_filter")
            with cf2:
                risk_filter = st.selectbox("风险筛选", ["全部"] + RISK_LEVELS, key="prod_risk_filter")
            with cf3:
                avail_filter = st.selectbox("可购买筛选", ["全部", "仍可购买", "已下架"], key="prod_avail_filter")

            if type_filter != "全部":
                products = [p for p in products if p["product_type"] == type_filter]
            if risk_filter != "全部":
                products = [p for p in products if p["risk_level"] == risk_filter]
            if avail_filter == "仍可购买":
                products = [p for p in products if p["still_available"]]
            elif avail_filter == "已下架":
                products = [p for p in products if not p["still_available"]]

            st.caption(f"共 {len(products)} 条记录")

            df_data = []
            for p in products:
                df_data.append({
                    "产品名": p["name"],
                    "发行方": p["issuer"],
                    "类型": p["product_type"],
                    "风险": p["risk_level"],
                    "期限": f"{p['term_days']}天",
                    "年化": p["expected_annual_return"] or "—",
                    "保本": "✅" if p["capital_protected"] else "—",
                    "可购": "✅" if p["still_available"] else "已下架",
                })
            import pandas as pd
            pdf = pd.DataFrame(df_data)
            st.dataframe(pdf, use_container_width=True, hide_index=True)

            opts = []
            for p in products:
                opts.append(f"{p['name']} | {p['issuer']} | {p['product_type']} | {p['risk_level']} | {p['term_days']}天 | {'可购' if p['still_available'] else '已下架'}")
            sel = st.selectbox("选择产品", opts, key="prod_select", label_visibility="collapsed")
            idx = opts.index(sel)
            sel_p = products[idx]
            sel_id = sel_p["id"]
            c1, c2, _ = st.columns([1, 1, 4])
            if c1.button("✏️ 编辑", key="prod_edit_btn"):
                st.session_state.prod_form_mode = "edit"
                st.session_state.prod_edit_id = sel_id
                st.rerun()
            if sel_p["still_available"]:
                if c2.button("创建持仓", key="prod_create_btn"):
                    st.session_state.hold_form_mode = "add"
                    st.session_state.hold_edit_id = None
                    st.session_state.prefill_product_id = sel_p["id"]
                    st.success(f"已预填产品「{sel_p['name']}」的数据，请切换到「持仓」标签页完成录入。")
            else:
                if c2.button("🗑 删除", key="prod_del_btn"):
                    st.session_state.prod_confirm_del = sel_id
                    st.rerun()
        else:
            st.info("暂无产品，点击上方「＋ 新增产品」开始录入。在银行 App 看到想买的产品时，花 30 秒录进来。")

# ── 记录（现金流）──
with tabs[3]:
    st.divider()
    st.subheader("现金流事件")

    if "cf_form_mode" not in st.session_state:
        st.session_state.cf_form_mode = None
    if "cf_edit_id" not in st.session_state:
        st.session_state.cf_edit_id = None
    if "cf_confirm_del" not in st.session_state:
        st.session_state.cf_confirm_del = None

    EXPENSE_CATEGORIES = ["房租", "车费", "购物", "餐饮", "保险", "还贷", "转账", "其他（需注明）"]

    def show_cf_form(mode):
        if mode == "edit" and st.session_state.cf_edit_id:
            e = get_cashflow_event(st.session_state.cf_edit_id)
        else:
            e = None

        with st.form("cashflow_form"):
            st.markdown("**新增记录**" if mode == "add" else "**编辑记录**")
            st.caption("收入/支出会直接联动账户余额。删除记录时会自动还原余额。")

            event_type = st.selectbox("类型 *", ["支出", "收入"], index=1 if (e and e["event_type"] == "收入") else 0)

            accounts = get_all_accounts()
            account_options = {f"{a['name']} ({a['platform']})": a["id"] for a in accounts}
            if not account_options:
                st.error("请先创建账户")
                st.stop()
            if e and e["account_id"]:
                cur_label = next((k for k, v in account_options.items() if v == e["account_id"]), list(account_options.keys())[0])
            else:
                cur_label = list(account_options.keys())[0]
            account_label = st.selectbox("关联账户 *", list(account_options.keys()), index=list(account_options.keys()).index(cur_label))
            account_id = account_options[account_label]

            name = st.text_input("名称 *", value=e["name"] if e else "", help="如工资、奖金、房租、购物等")

            col1, col2 = st.columns(2)
            with col1:
                amount = st.text_input("金额 *", value=e["amount"] if e else "")
            with col2:
                cur = CURRENCIES.index(e["currency"]) if e else 0
                currency = st.selectbox("币种 *", CURRENCIES, index=cur)

            col_d1, col_d2 = st.columns(2)
            with col_d1:
                ev_date = st.date_input("日期 *", value=date.fromisoformat(e["event_date"]) if e and e["event_date"] else date.today())
            with col_d2:
                notes_val = e["notes"] if e else ""
                if notes_val and notes_val not in EXPENSE_CATEGORIES:
                    cat_idx = len(EXPENSE_CATEGORIES) - 1  # "其他"
                elif notes_val:
                    cat_idx = EXPENSE_CATEGORIES.index(notes_val)
                else:
                    cat_idx = 0
                cat_sel = st.selectbox("用途/分类", EXPENSE_CATEGORIES, index=cat_idx)
                if cat_sel == "其他（需注明）":
                    notes = st.text_input("请注明用途", value=notes_val if notes_val not in [c for c in EXPENSE_CATEGORIES if c != "其他（需注明）"] else "")
                else:
                    notes = cat_sel

            is_recurring = st.checkbox("周期性", value=bool(e["is_recurring"]) if e else False)
            cycle = None
            if is_recurring:
                cycle = st.selectbox("周期", ["每月", "每季", "每年"], index=0 if not e or not e.get("cycle") or e["cycle"] == "每月" else (1 if e["cycle"] == "每季" else 2))

            col_save, col_cancel = st.columns([1, 4])
            with col_save:
                submitted = st.form_submit_button("保存")
            with col_cancel:
                cancelled = st.form_submit_button("取消")

            if submitted:
                errors = []
                if not name.strip():
                    errors.append("名称不能为空")
                try:
                    d = Decimal(amount)
                    if d <= 0:
                        errors.append("金额必须大于 0")
                except InvalidOperation:
                    errors.append("金额格式不正确")
                if errors:
                    for err in errors:
                        st.error(err)
                    st.stop()

                params = {
                    "event_type": event_type,
                    "name": name.strip(),
                    "amount": amount.strip(),
                    "currency": currency,
                    "account_id": account_id,
                    "notes": notes.strip() if notes else None,
                    "is_recurring": 1 if is_recurring else 0,
                    "cycle": cycle if is_recurring else None,
                    "event_date": ev_date.isoformat(),
                }

                if mode == "add":
                    insert_cashflow_event(**params)
                    st.success(f"已记录{event_type}「{name}」，账户余额已联动更新。")
                else:
                    update_cashflow_event(st.session_state.cf_edit_id, **params)
                    st.success(f"已更新记录「{name}」，账户余额已重新计算。")
                st.session_state.cf_form_mode = None
                st.session_state.cf_edit_id = None
                st.rerun()

            if cancelled:
                st.session_state.cf_form_mode = None
                st.session_state.cf_edit_id = None
                st.rerun()

    def show_cf_delete(event_id):
        e = get_cashflow_event(event_id)
        if not e:
            st.session_state.cf_confirm_del = None
            st.rerun()
        direction = "加回" if e["event_type"] == "支出" else "扣除"
        st.warning(f"确认删除「{e['name']}」({e['event_type']} {e['amount']} {e['currency']})？删除后将{direction}关联账户余额。")
        c1, c2, c3 = st.columns([1, 1, 4])
        if c1.button("确认删除", key="confirm_cf_del"):
            delete_cashflow_event(event_id)
            st.success(f"已删除记录，账户余额已还原。")
            st.session_state.cf_confirm_del = None
            st.rerun()
        if c2.button("取消", key="cancel_cf_del"):
            st.session_state.cf_confirm_del = None
            st.rerun()

    # main flow
    accounts_exist = len(get_all_accounts()) > 0

    # Add form: collapsed expander (only when accounts exist)
    if st.session_state.cf_form_mode == "add":
        if not accounts_exist:
            st.error("请先创建账户")
            st.session_state.cf_form_mode = None
        else:
            with st.expander("＋ 新增记录", expanded=True):
                show_cf_form("add")
    elif st.session_state.cf_form_mode is None and st.session_state.cf_confirm_del is None and accounts_exist:
        with st.expander("＋ 新增记录"):
            show_cf_form("add")

    # Edit form: expanded when triggered
    if st.session_state.cf_form_mode == "edit":
        with st.expander("✏️ 编辑记录", expanded=True):
            show_cf_form("edit")

    if st.session_state.cf_confirm_del is not None:
        with st.expander("🗑 删除记录", expanded=True):
            show_cf_delete(st.session_state.cf_confirm_del)

    if st.session_state.cf_form_mode is None and st.session_state.cf_confirm_del is None:
        if not accounts_exist:
            st.info("请先在「账户」标签页创建账户。")
        else:
            events = get_all_cashflow_events()
            if events:
                df_data = []
                for e in events:
                    df_data.append({
                        "日期": e["event_date"],
                        "类型": f"🟢 收入" if e["event_type"] == "收入" else "🔴 支出",
                        "账户": e["account_name"] or "—",
                        "金额": e["amount"],
                        "币种": e["currency"],
                        "名称": e["name"],
                        "用途": e["notes"] or "—",
                    })
                import pandas as pd
                df = pd.DataFrame(df_data)
                st.dataframe(df, use_container_width=True, hide_index=True)

                opts = [f"{e['event_date']} | {'🟢' if e['event_type'] == '收入' else '🔴'}{e['event_type']} | {e['name']} | {e['amount']} {e['currency']}" for e in events]
                sel = st.selectbox("选择现金流记录", opts, key="cf_select", label_visibility="collapsed")
                idx = opts.index(sel)
                sel_id = events[idx]["id"]
                c1, c2, _ = st.columns([1, 1, 4])
                if c1.button("✏️ 编辑", key="cf_edit_btn"):
                    st.session_state.cf_form_mode = "edit"
                    st.session_state.cf_edit_id = sel_id
                    st.rerun()
                if c2.button("🗑 删除", key="cf_del_btn"):
                    st.session_state.cf_confirm_del = sel_id
                    st.rerun()
            else:
                st.info("暂无现金流记录")

# ── 管理（设置）──
with tabs[4]:
    st.divider()
    st.subheader("设置")

    # ── 活期水位线 ──
    with st.expander("活期水位线"):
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

    # ── 汇率 ──
    with st.expander("汇率"):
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

    # ── 数据导出 ──
    with st.expander("数据备份 / 导出"):
        all_data = export_all_data()
        json_str = json.dumps(all_data, ensure_ascii=False, indent=2)
        today_str = date.today().isoformat()

        col_exp1, col_exp2, col_exp3 = st.columns(3)
        with col_exp1:
            st.download_button(
                label="⬇ 下载 JSON",
                data=json_str,
                file_name=f"backup_{today_str}.json",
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
                    label="⬇ 下载 CSV",
                    data=csv_data,
                    file_name=f"backup_{today_str}.csv",
                    mime="text/csv",
                )
            else:
                st.caption("暂无数据可导出")
        with col_exp3:
            if st.button("💾 保存到备份目录"):
                backup_dir = os.path.join(os.path.dirname(__file__), "backups")
                os.makedirs(backup_dir, exist_ok=True)
                json_path = os.path.join(backup_dir, f"backup_{today_str}.json")
                csv_path = os.path.join(backup_dir, f"backup_{today_str}.csv")
                with open(json_path, "w", encoding="utf-8") as f:
                    f.write(json_str)
                if rows:
                    df.to_csv(csv_path, index=False, encoding="utf-8-sig")
                st.success(f"已保存到 backups/ 目录\n\nJSON: {json_path}\n\nCSV: {csv_path}")
                st.caption("此目录在 .gitignore 中已排除，不会被 Git 存档。")

        st.caption("「下载」按钮走浏览器默认下载文件夹；「保存到备份目录」直接写入项目 `backups/` 文件夹。")

    # ── 数据导入 ──
    with st.expander("数据导入"):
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
