/**
 * 工作流编辑页 —— 加载详情后用 WorkflowForm 回填编辑
 *
 * 设计原理：
 * - 通过路由参数 :id 拉取后端最新详情，避免依赖列表页传参导致脏数据
 * - 把后端 Workflow 转换为 FormState（toFormState）后注入 WorkflowForm
 * - 提交动作改为 updateWorkflow，复用同一份字段校验与序列化
 */
import { useNavigate, useParams } from 'react-router-dom';
import { useRequest } from 'alova/client';
import { toast } from 'sonner';
import { alovaInstance } from '@/lib/alova';
import { updateWorkflow, type Workflow } from '@/api/client';
import { INITIAL_FORM, type FormState } from '@/lib/workflow-form';
import { WorkflowForm } from '@/components/workflow/WorkflowForm';

/** 详情请求方法工厂：交给 alova 缓存与状态管理 */
const getWorkflowMethod = (id: string) => alovaInstance.Get<Workflow>(`/workflows/${id}`);

export default function WorkflowEdit() {
  const navigate = useNavigate();
  const { id = '' } = useParams<{ id: string }>();
  const { data, loading, error } = useRequest(() => getWorkflowMethod(id), { immediate: !!id });

  if (loading) {
    return <div className="text-sm text-muted-foreground">加载中…</div>;
  }
  if (error) {
    return <div className="text-sm text-destructive">加载失败：{error.message}</div>;
  }
  if (!data) {
    return <div className="text-sm text-muted-foreground">未找到工作流</div>;
  }

  return (
    <WorkflowForm
      title="编辑工作流"
      submitText="保存"
      initialForm={toFormState(data)}
      onSubmit={async (payload) => {
        const updated = await updateWorkflow(id, payload);
        toast.success(`工作流「${updated?.name ?? payload.name}」保存成功`);
        navigate('/workflows');
      }}
      onCancel={() => navigate('/workflows')}
    />
  );
}

/**
 * 将后端 Workflow 转换为 FormState
 *
 * @remarks
 * - 字符串字段缺省时回退为空串，避免受控 input 报 uncontrolled→controlled 警告
 * - deploy.mode 直接复用，containerName / imageName 缺省回退空串
 */
function toFormState(wf: Workflow): FormState {
  const firstPort = wf.deploy?.ports?.[0];
  return {
    ...INITIAL_FORM,
    name: wf.name,
    repositoryUrl: wf.repositoryUrl ?? '',
    branch: wf.branch ?? '',
    cloneDir: wf.cloneDir ?? '',
    deployMode: wf.deploy?.mode ?? 'download',
    imageName: wf.deploy?.imageName ?? '',
    containerName: wf.deploy?.containerName ?? '',
    hostPort: firstPort?.hostPort ? String(firstPort.hostPort) : '',
    containerPort: firstPort?.containerPort ? String(firstPort.containerPort) : '',
    plugins: wf.plugins ?? [],
  };
}
