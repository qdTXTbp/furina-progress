# Furina Progress 2.0｜冰蓝工作台

## 设计方案
A 信息矩阵：将项目/阶段、真实会话状态、进度、任务分布和更新时间横向对齐。B 双列卡片：大数字、项目强调色更鲜明，但状态对比需要跨卡片视线跳转，暂无计划的卡片空间浪费。选择 A；工作台保留紧凑会话导航与单项目详情，和总览自由切换。截图均为同一组合成项目，非真实进度。

## 视觉准则
- 浅色：雾白 #EDF3F8、白 #FFFFFF、藏青 #172C42、冰蓝 #176B8B、香槟金 #AE8845。深色：深海 #111C2A、面板 #192736、文字 #E7EFF7、冰蓝 #79CBEB、金 #E2C98B。
- 共享语义色、线性SVG状态图标、4/8px间距体系、等宽进度数字、细描边和受控阴影。运行、待续、完成、阻塞、未知均有图标和标签。浅/深/系统主题，偏好仅本地保存。
- 选择卡片和任务表两层信息结构；未完成项默认优先，保留筛选、搜索、分页、验证依据和测试标签。
- 120–280ms动效：按钮反馈、实际位置变化的重排、状态提示；原生鼠标拖拽浮动图、触屏浮层、目标指示、上下移动与方向键。减少动态效果设置时关闭动画。
- 所有资源自包含，继续/暂停与额度保护沿用原控制协议；UI偏好存储字段与报告、缓存和额度文件独立，不自动改动原始数据。

## 验收
隔离合成环境：1920×1080、1366×768、800×800、420×820 的总览+工作台（共8种布局），4项目及65项清单、运行/停止/未知/阻塞/无计划、额度历史快照与禁止续跑；鼠标拖动、上下移动、优先级、搜索、分页、主题与布局持久化、快速切换竞争、暂停取消/请求/继续许可、阈值验证、模拟MCP宿主实际调用真实本地RPC。均通过。未实际启动或中断任何真实会话；真实宿主需打开新版资源。

## 设计参考
- https://developers.openai.com/blog/designing-delightful-frontends-with-gpt-5-4
- https://linear.app/docs/display-options
- https://fluent2.microsoft.design/design-tokens
- https://fluent2.microsoft.design/motion
- https://www.carbondesignsystem.com/building-blocks/data-visualization/dashboards
- https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines

- 额外验收：方向键与上下移动、合成报告从63%更新到65%、减少动效模式、深色/系统主题、快速切换并发；通过。文本与状态色关键8组对比度：浅色最低5.19:1，深色最低6.04:1（按设计变量计算）。本地30项自动化测试通过。
