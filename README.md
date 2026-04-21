# ContractFlow

ContractFlow 是一个接口交付与联调工作台。  
它可以把一份 OpenAPI / Swagger 规范文件，转换成一套真正能用的开发工具链，覆盖接口文档浏览、Mock 生成、在线调试、环境变量管理、版本对比和导出能力。

## 项目定位

这个项目不是单纯的“接口文档查看页”，而是一个围绕接口交付和联调场景构建的本地工作台，适合下面这些真实开发场景：

- 前后端联调
- 外包项目接口交付
- 第三方平台接口对接
- 二开项目的接口梳理与验证
- 版本迭代中的接口变更核对

## 当前已实现能力

目前这版 MVP 已经打通了完整闭环：

- 创建项目
- 导入 OpenAPI / Swagger 规范
- 支持 `json`、`yaml`、`yml`
- 解析接口路径、方法、参数、请求体、响应体
- 浏览接口详情
- 生成基础 Mock 接口
- 多环境变量管理
- 在线调试真实请求
- 保存测试用例
- 查看测试历史
- 对比不同规范版本的接口差异
- 导出 `curl`
- 导出 Postman Collection
- 导出 Postman Environment

## 核心流程

```mermaid
flowchart LR
  A["导入接口规范"] --> B["解析接口结构"]
  B --> C["浏览接口文档"]
  B --> D["生成 Mock 接口"]
  B --> E["保存测试用例"]
  E --> F["发起真实请求"]
  F --> G["记录测试历史"]
  B --> H["对比规范版本"]
  F --> I["导出 Curl / Postman"]
```

## 技术栈

- 前端：React + Vite + TypeScript
- 后端：FastAPI
- 数据库：SQLite + SQLAlchemy
- 规范解析：PyYAML + 内部统一解析层
- HTTP 调试：httpx

## 目录结构

```text
backend/
  app/
    api/          # 后端接口
    core/         # 配置与通用设置
    schemas/      # 请求和响应模型
    services/     # 规范解析、Mock、Diff、导出、调试执行
    static/       # 旧版静态壳资源
frontend/
  src/            # React 工作台前端
storage/          # SQLite 数据库与上传文件
test-assets/      # 测试示例、回归脚本、检查清单
docker-compose.yml
```

## 主要后端模块

- `spec_parser`：把 OpenAPI / Swagger 统一转换成内部接口结构
- `mock_service`：根据响应 schema 生成占位数据并匹配 Mock 路径
- `test_runner`：应用环境变量并发起真实 HTTP 请求
- `spec_diff`：比较不同版本规范的新增、删除和变更接口
- `export_service`：生成 `curl`、Postman Collection 和 Postman Environment

## 本地运行

### 1. 启动后端

在你的机器上，当前已经验证可用的 Python 路径是 `D:\python\python.exe`。

```powershell
cd D:\ContractFlow\backend
D:\python\python.exe -m uvicorn app.main:app --reload
```

如果 `frontend/dist` 已存在，FastAPI 会直接托管构建后的前端页面：

- [http://127.0.0.1:8000](http://127.0.0.1:8000)

### 2. 前端开发模式

终端 1：

```powershell
cd D:\ContractFlow\backend
D:\python\python.exe -m uvicorn app.main:app --reload
```

终端 2：

```powershell
cd D:\ContractFlow\frontend
D:\Node.js\npm.cmd run dev
```

Vite 会把 `/api` 请求代理到 `http://127.0.0.1:8000`。

### 3. 构建前端

```powershell
cd D:\ContractFlow\frontend
D:\Node.js\npm.cmd run build
```

构建完成后，后端会自动提供 `frontend/dist` 中的页面资源。

## Docker 运行

先构建前端：

```powershell
cd D:\ContractFlow\frontend
D:\Node.js\npm.cmd run build
```

然后启动容器：

```powershell
cd D:\ContractFlow
docker compose up --build
```

打开：

- [http://127.0.0.1:8000](http://127.0.0.1:8000)

## 测试资产

仓库中已经包含一套可复用的测试与演示材料，位于 `test-assets/`：

- `test-assets/samples/`：两份示例接口规范，可用于导入和版本 diff 演示
- `test-assets/CHECKLIST.md`：手工检查清单
- `test-assets/smoke_test.py`：自动化烟雾测试脚本

运行方式：

```powershell
cd D:\ContractFlow\backend
D:\python\python.exe ..\test-assets\smoke_test.py
```

我已经实际跑过这套回归，验证通过的链路包括：

- 健康检查
- 创建项目
- 导入规范
- 浏览接口详情
- Mock 响应
- 环境变量更新
- 在线调试请求
- 保存测试用例
- 测试历史
- Curl 导出
- 规范版本 diff
- Postman Collection / Environment 导出

## 当前边界

当前版本仍然是本地 MVP，暂未实现：

- 登录与权限
- 多人协作
- 高级 Mock 规则编辑
- 语义级 OpenAPI diff 引擎
- 云端部署后的多租户能力

## 下一步可继续补强

- 测试历史增加更完整的请求与响应元信息
- Mock 规则可视化编辑
- 更好的 README 截图与演示视频
- 首页和工作台进一步产品化包装

## 项目说明

这是一个面向真实联调场景设计的本地工具型项目，也会作为我的第一个 vibecoding 项目作品进行展示。
