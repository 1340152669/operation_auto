/**
 * UserToolbar —— 用户列表筛选与创建入口
 *
 * @remarks
 * - 设计原理：工具条是列表页固定交互区域，独立后页面文件只负责编排数据流。
 * - 筛选条件变化由父级处理，便于统一重置分页。
 */
import { Plus, Search } from 'lucide-react';
import type { UserListParams, UserStatus } from '@/api/users';
import { DateTimePicker } from '@/components/workflow/DateTimePicker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fromIsoFilter, toIsoOrUndefined } from '@/lib/date-filter';

interface UserToolbarProps {
  /** 用户名称草稿值 */
  draftUsername: string;
  /** 手机号码草稿值 */
  draftPhone: string;
  /** 已提交筛选条件 */
  filters: Omit<UserListParams, 'page' | 'pageSize'>;
  /** 是否拥有创建用户权限；缺省视为有权限 */
  canCreate?: boolean;
  /** 用户名称草稿变更 */
  onDraftUsernameChange: (value: string) => void;
  /** 手机号码草稿变更 */
  onDraftPhoneChange: (value: string) => void;
  /** 单个筛选条件变更 */
  onFilterChange: <K extends keyof Omit<UserListParams, 'page' | 'pageSize'>>(key: K, value: Omit<UserListParams, 'page' | 'pageSize'>[K]) => void;
  /** 创建用户入口 */
  onCreate: () => void;
}

export function UserToolbar({ draftUsername, draftPhone, filters, canCreate = true, onDraftUsernameChange, onDraftPhoneChange, onFilterChange, onCreate }: UserToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput placeholder="按用户名称筛选" value={draftUsername} onChange={onDraftUsernameChange} />
        <SearchInput placeholder="按手机号码筛选" value={draftPhone} onChange={onDraftPhoneChange} />
        <Select value={filters.status ?? 'all'} onValueChange={(value) => onFilterChange('status', value === 'all' ? undefined : (value as UserStatus))}>
          <SelectTrigger className="w-36"><SelectValue placeholder="状态" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部状态</SelectItem>
            <SelectItem value="normal">正常</SelectItem>
            <SelectItem value="disabled">停用</SelectItem>
          </SelectContent>
        </Select>
        <div className="w-56">
          <DateTimePicker value={fromIsoFilter(filters.createdAtFrom)} onChange={(v) => onFilterChange('createdAtFrom', toIsoOrUndefined(v))} placeholder="创建开始时间" />
        </div>
        <span className="text-sm text-muted-foreground">至</span>
        <div className="w-56">
          <DateTimePicker value={fromIsoFilter(filters.createdAtTo)} onChange={(v) => onFilterChange('createdAtTo', toIsoOrUndefined(v))} placeholder="创建结束时间" />
        </div>
      </div>
      {canCreate && (
        <Button type="button" onClick={onCreate}>
          <Plus className="h-4 w-4" />
          创建用户
        </Button>
      )}
    </div>
  );
}

function SearchInput({ placeholder, value, onChange }: { placeholder: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative w-52">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="pl-9" />
    </div>
  );
}
