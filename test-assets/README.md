# ContractFlow 测试资产说明

这个目录用于存放可复用的测试示例和回归脚本。

包含内容：

- `samples/user-service-v1.yaml`：第一版接口规范示例
- `samples/user-service-v2.yaml`：第二版接口规范示例，用于版本 diff 演示
- `CHECKLIST.md`：手工检查清单
- `smoke_test.py`：自动化烟雾测试脚本

在 `D:\ContractFlow\backend` 目录下运行：

```powershell
D:\python\python.exe ..\test-assets\smoke_test.py
```

这个脚本会验证：

- 健康检查
- 项目创建
- 规范导入
- 接口详情读取
- Mock 响应
- 环境变量
- 在线调试请求
- 测试用例保存
- 测试历史
- Curl 导出
- 版本 diff
- Postman 导出
