import streamlit as st
from models import (
    init_db, get_all_accounts, get_account,
    insert_account, update_account, delete_account,
    count_holdings_for_account,
)
from decimal import Decimal, InvalidOperation

st.set_page_config(page_title="个人资产追踪", layout="wide")
init_db()

st.title("个人资产追踪")

tabs = st.tabs(["总览", "账户", "持仓", "到期日历", "产品目录", "现金流", "设置"])

# ── 总览 ──
with tabs[0]:
    st.subheader("总资产看板")
    st.info("待实现 — 总资产、自由/锁定拆分、平台分布、币种分布、待办横幅")

# ═══════════════════════════════════════════
# 账户管理
# ═══════════════════════════════════════════
with tabs[1]:
    st.subheader("账户管理")

    # ── session state init ──
    if "acct_form_mode" not in st.session_state:
        st.session_state.acct_form_mode = None      # None | "add" | "edit"
    if "acct_edit_id" not in st.session_state:
        st.session_state.acct_edit_id = None
    if "acct_confirm_del" not in st.session_state:
        st.session_state.acct_confirm_del = None

    ACCOUNT_TYPES = ["银行", "三方支付", "券商"]
    CURRENCIES = ["CNY", "GBP", "USD", "EUR"]
    REGIONS = ["境内", "境外"]
    PLATFORMS = [
        "工行", "建行", "农行", "中行", "交行", "招行",
        "浦发", "中信", "兴业", "光大", "民生", "平安", "邮储",
        "微信", "支付宝",
        "HSBC UK", "工行Visa", "苏格兰银行",
        "Barclays", "Lloyds", "NatWest", "HSBC HK", "中银香港",
        "华泰证券", "老虎证券", "富途证券",
    ]

    # ── helper: show add/edit form ──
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
                idx_p = len(PLATFORMS)  # "其他"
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
                # validate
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
                    st.stop()  # keep form open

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

    # ── handle delete confirmation ──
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

    # ── main flow ──

    # Add button
    if st.session_state.acct_form_mode is None:
        if st.button("＋ 新增账户"):
            st.session_state.acct_form_mode = "add"
            st.rerun()

    # Show form if adding/editing
    if st.session_state.acct_form_mode in ("add", "edit"):
        show_account_form(st.session_state.acct_form_mode)

    # Show delete confirmation if pending
    if st.session_state.acct_confirm_del is not None:
        show_delete_confirm(st.session_state.acct_confirm_del)

    # ── account table ──
    if st.session_state.acct_form_mode is None and st.session_state.acct_confirm_del is None:
        accounts = get_all_accounts()
        if accounts:
            # header row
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

# ── 持仓 ──
with tabs[2]:
    st.subheader("持仓管理")
    st.info("待实现 — 固收持仓列表、新增、编辑、删除、状态流转")

# ── 到期日历 ──
with tabs[3]:
    st.subheader("到期日历")
    st.info("待实现 — 逾期高亮、未来到期排序")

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
    st.info("待实现 — 水位线、汇率、数据导出/导入")
