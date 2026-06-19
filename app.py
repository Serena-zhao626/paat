import streamlit as st
from models import init_db

st.set_page_config(page_title="个人资产追踪", layout="wide")

# Initialize database (creates tables if first run)
init_db()

st.title("个人资产追踪")

tabs = st.tabs(["总览", "账户", "持仓", "到期日历", "产品目录", "现金流", "设置"])

with tabs[0]:
    st.subheader("总资产看板")
    st.info("待实现 — 总资产、自由/锁定拆分、平台分布、币种分布、待办横幅")

with tabs[1]:
    st.subheader("账户管理")
    st.info("待实现 — 账户列表、新增、编辑、删除")

with tabs[2]:
    st.subheader("持仓管理")
    st.info("待实现 — 固收持仓列表、新增、编辑、删除、状态流转")

with tabs[3]:
    st.subheader("到期日历")
    st.info("待实现 — 逾期高亮、未来到期排序")

with tabs[4]:
    st.subheader("产品目录")
    st.info("待实现 — 产品列表、新增、编辑、删除、自动预填")

with tabs[5]:
    st.subheader("现金流事件")
    st.info("待实现 — 收入/支出记录、仅展示不参与计算")

with tabs[6]:
    st.subheader("设置")
    st.info("待实现 — 水位线、汇率、数据导出/导入")
