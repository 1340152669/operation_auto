/**
 * 工作流创建页 —— 复用 WorkflowForm，仅注入提交动作
 *
 * 设计原理：
 * - 表单状态、字段校验、插件 DnD 全部托管给 WorkflowForm
 * - 本页仅承担"调用 createWorkflow + 成功后跳转"两件事，符合最小职责
 */
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { createWorkflow } from '@/api/client';
import { WorkflowForm } from '@/components/workflow/WorkflowForm';

export default function WorkflowCreate() {
  const navigate = useNavigate();

  return (
    <WorkflowForm
      title="创建工作流"
      submitText="创建"
      onSubmit={async (payload) => {
        const created = await createWorkflow(payload);
        // 成功后再跳转：toast 由全局 Toaster 渲染，不会被路由切换打断
        toast.success(`工作流「${created?.name ?? payload.name}」创建成功`);
        navigate('/workflows');
      }}
      onCancel={() => navigate('/workflows')}
    />
  );
}
