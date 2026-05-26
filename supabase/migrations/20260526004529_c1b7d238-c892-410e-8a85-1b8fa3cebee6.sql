
-- ============ ENUMS ============
CREATE TYPE matter_type AS ENUM ('破产','清算','重整','诉讼','仲裁','执行','合同审查','法律顾问','专项服务','其他');
CREATE TYPE matter_status AS ENUM ('进行中','暂停','已结案','归档');
CREATE TYPE priority_level AS ENUM ('高','中','低');
CREATE TYPE risk_level AS ENUM ('高','中','低');
CREATE TYPE task_status AS ENUM ('待处理','进行中','已完成','已搁置');
CREATE TYPE deadline_status AS ENUM ('待处理','进行中','已完成','已延期');
CREATE TYPE risk_status AS ENUM ('待评估','跟踪中','已缓解','已化解','已发生');
CREATE TYPE expense_status AS ENUM ('待提交','已提交','已审批','已报销','已驳回');

-- ============ helper: updated_at trigger ============
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

-- ============ MATTERS ============
CREATE TABLE public.matters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type matter_type NOT NULL DEFAULT '其他',
  client TEXT DEFAULT '',
  opponent TEXT DEFAULT '',
  authority TEXT DEFAULT '',
  case_number TEXT DEFAULT '',
  stage TEXT DEFAULT '',
  owner TEXT DEFAULT '',
  assistants TEXT DEFAULT '',
  start_date DATE,
  status matter_status NOT NULL DEFAULT '进行中',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX matters_owner_idx ON public.matters(owner_id);
CREATE TRIGGER matters_touch BEFORE UPDATE ON public.matters FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
ALTER TABLE public.matters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "matters_select_own" ON public.matters FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "matters_insert_own" ON public.matters FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "matters_update_own" ON public.matters FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "matters_delete_own" ON public.matters FOR DELETE TO authenticated USING (owner_id = auth.uid());

-- ============ WORK_LOGS ============
CREATE TABLE public.work_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  matter_id UUID REFERENCES public.matters(id) ON DELETE SET NULL,
  log_date DATE NOT NULL DEFAULT CURRENT_DATE,
  work_type TEXT DEFAULT '',
  content TEXT NOT NULL,
  handler TEXT DEFAULT '',
  participants TEXT DEFAULT '',
  hours NUMERIC(5,2) DEFAULT 0,
  output TEXT DEFAULT '',
  next_step TEXT DEFAULT '',
  done BOOLEAN NOT NULL DEFAULT false,
  billable BOOLEAN NOT NULL DEFAULT true,
  out_of_scope BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX work_logs_owner_idx ON public.work_logs(owner_id);
CREATE INDEX work_logs_matter_idx ON public.work_logs(matter_id);
CREATE INDEX work_logs_date_idx ON public.work_logs(log_date DESC);
CREATE TRIGGER work_logs_touch BEFORE UPDATE ON public.work_logs FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
ALTER TABLE public.work_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "work_logs_select_own" ON public.work_logs FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "work_logs_insert_own" ON public.work_logs FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "work_logs_update_own" ON public.work_logs FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "work_logs_delete_own" ON public.work_logs FOR DELETE TO authenticated USING (owner_id = auth.uid());

-- ============ DEADLINES ============
CREATE TABLE public.deadlines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  matter_id UUID REFERENCES public.matters(id) ON DELETE SET NULL,
  matter_text TEXT NOT NULL,
  basis TEXT DEFAULT '',
  start_date DATE,
  days INTEGER DEFAULT 0,
  due_date DATE NOT NULL,
  remind_date DATE,
  responsible TEXT DEFAULT '',
  status deadline_status NOT NULL DEFAULT '待处理',
  risk risk_level NOT NULL DEFAULT '中',
  ref_doc TEXT DEFAULT '',
  confirmed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX deadlines_owner_idx ON public.deadlines(owner_id);
CREATE INDEX deadlines_matter_idx ON public.deadlines(matter_id);
CREATE INDEX deadlines_due_idx ON public.deadlines(due_date);
CREATE TRIGGER deadlines_touch BEFORE UPDATE ON public.deadlines FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
ALTER TABLE public.deadlines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deadlines_select_own" ON public.deadlines FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "deadlines_insert_own" ON public.deadlines FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "deadlines_update_own" ON public.deadlines FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "deadlines_delete_own" ON public.deadlines FOR DELETE TO authenticated USING (owner_id = auth.uid());

-- ============ TODOS ============
CREATE TABLE public.todos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  matter_id UUID REFERENCES public.matters(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  source TEXT DEFAULT '',
  responsible TEXT DEFAULT '',
  collaborator TEXT DEFAULT '',
  priority priority_level NOT NULL DEFAULT '中',
  due_date DATE,
  blocker TEXT DEFAULT '',
  next_action TEXT DEFAULT '',
  status task_status NOT NULL DEFAULT '待处理',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX todos_owner_idx ON public.todos(owner_id);
CREATE INDEX todos_matter_idx ON public.todos(matter_id);
CREATE INDEX todos_due_idx ON public.todos(due_date);
CREATE TRIGGER todos_touch BEFORE UPDATE ON public.todos FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
ALTER TABLE public.todos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "todos_select_own" ON public.todos FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "todos_insert_own" ON public.todos FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "todos_update_own" ON public.todos FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "todos_delete_own" ON public.todos FOR DELETE TO authenticated USING (owner_id = auth.uid());

-- ============ DOCUMENTS ============
CREATE TABLE public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  matter_id UUID REFERENCES public.matters(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  file_type TEXT DEFAULT '',
  author TEXT DEFAULT '',
  reviser TEXT DEFAULT '',
  doc_date DATE DEFAULT CURRENT_DATE,
  version TEXT DEFAULT 'v1',
  sent_to TEXT DEFAULT '',
  link TEXT DEFAULT '',
  sent BOOLEAN NOT NULL DEFAULT false,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX documents_owner_idx ON public.documents(owner_id);
CREATE INDEX documents_matter_idx ON public.documents(matter_id);
CREATE TRIGGER documents_touch BEFORE UPDATE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "documents_select_own" ON public.documents FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "documents_insert_own" ON public.documents FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "documents_update_own" ON public.documents FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "documents_delete_own" ON public.documents FOR DELETE TO authenticated USING (owner_id = auth.uid());

-- ============ RISKS ============
CREATE TABLE public.risks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  matter_id UUID REFERENCES public.matters(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  level risk_level NOT NULL DEFAULT '中',
  status risk_status NOT NULL DEFAULT '待评估',
  identified_date DATE DEFAULT CURRENT_DATE,
  responsible TEXT DEFAULT '',
  mitigation TEXT DEFAULT '',
  impact TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX risks_owner_idx ON public.risks(owner_id);
CREATE INDEX risks_matter_idx ON public.risks(matter_id);
CREATE TRIGGER risks_touch BEFORE UPDATE ON public.risks FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
ALTER TABLE public.risks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "risks_select_own" ON public.risks FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "risks_insert_own" ON public.risks FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "risks_update_own" ON public.risks FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "risks_delete_own" ON public.risks FOR DELETE TO authenticated USING (owner_id = auth.uid());

-- ============ COMMUNICATIONS ============
CREATE TABLE public.communications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  matter_id UUID REFERENCES public.matters(id) ON DELETE SET NULL,
  comm_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  channel TEXT DEFAULT '',
  counterparty TEXT DEFAULT '',
  subject TEXT NOT NULL,
  summary TEXT DEFAULT '',
  participants TEXT DEFAULT '',
  follow_up TEXT DEFAULT '',
  attachment_link TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX communications_owner_idx ON public.communications(owner_id);
CREATE INDEX communications_matter_idx ON public.communications(matter_id);
CREATE INDEX communications_date_idx ON public.communications(comm_date DESC);
CREATE TRIGGER communications_touch BEFORE UPDATE ON public.communications FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
ALTER TABLE public.communications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "communications_select_own" ON public.communications FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "communications_insert_own" ON public.communications FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "communications_update_own" ON public.communications FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "communications_delete_own" ON public.communications FOR DELETE TO authenticated USING (owner_id = auth.uid());

-- ============ EXPENSES ============
CREATE TABLE public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  matter_id UUID REFERENCES public.matters(id) ON DELETE SET NULL,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  category TEXT DEFAULT '',
  description TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  currency TEXT DEFAULT 'CNY',
  payment_method TEXT DEFAULT '',
  payer TEXT DEFAULT '',
  reimbursable BOOLEAN NOT NULL DEFAULT true,
  status expense_status NOT NULL DEFAULT '待提交',
  receipt_link TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX expenses_owner_idx ON public.expenses(owner_id);
CREATE INDEX expenses_matter_idx ON public.expenses(matter_id);
CREATE INDEX expenses_date_idx ON public.expenses(expense_date DESC);
CREATE TRIGGER expenses_touch BEFORE UPDATE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "expenses_select_own" ON public.expenses FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "expenses_insert_own" ON public.expenses FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "expenses_update_own" ON public.expenses FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "expenses_delete_own" ON public.expenses FOR DELETE TO authenticated USING (owner_id = auth.uid());
