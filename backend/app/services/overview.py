from app.schemas.overview import HighlightItem, OverviewResponse


def build_overview_payload() -> OverviewResponse:
    return OverviewResponse(
        name="ContractFlow",
        slogan="从接口规范到联调工作台。",
        goal=(
            "把上传的 OpenAPI 或 Swagger 文件转成一套真正可用的联调流程，"
            "支持文档浏览、Mock 生成、在线调试与版本协作。"
        ),
        mvp_scope=[
            HighlightItem(
                title="导入并解析规范",
                description="支持 JSON 或 YAML 文档上传，并统一转换成内部接口模型。",
            ),
            HighlightItem(
                title="浏览接口文档",
                description="在工作台中查看方法、路径、参数、请求体和响应结构。",
            ),
            HighlightItem(
                title="Mock 与调试",
                description="生成 Mock 地址，并结合环境变量发起真实请求调试接口。",
            ),
        ],
        backend_modules=[
            HighlightItem(
                title="规范导入",
                description="负责文件上传、格式识别与基础校验。",
            ),
            HighlightItem(
                title="规范解析",
                description="把 OpenAPI 与 Swagger 转成统一的内部接口结构。",
            ),
            HighlightItem(
                title="Mock 服务",
                description="根据 Schema 生成可用的占位响应数据。",
            ),
            HighlightItem(
                title="调试执行器",
                description="代理请求、应用环境变量，并记录调试结果。",
            ),
        ],
        architecture_flow=[
            HighlightItem(
                title="导入链路",
                description="上传规范 -> 校验格式 -> 解析结构 -> 持久化接口快照。",
            ),
            HighlightItem(
                title="浏览链路",
                description="加载接口列表 -> 展示接口详情 -> 准备 Mock 与调试入口。",
            ),
            HighlightItem(
                title="调试链路",
                description="应用环境变量 -> 发起请求 -> 查看响应体与响应元数据。",
            ),
        ],
    )
