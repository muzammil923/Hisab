import Ionicons from '@expo/vector-icons/Ionicons';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {
  ChipRow,
  EmptyState,
  Field,
  PrimaryButton,
  ProgressBar,
  SectionTitle,
  SheetModal,
  confirmAction,
  type IconName,
} from '../components/forms';
import { Mascot } from '../components/Mascot';
import { feedback } from '../feedback';
import { HISU_SHARE_TEXT } from '../hisu';
import {
  accountBalance,
  accountById,
  categoryById,
  currentMonthKey,
  formatDate,
  monthKey,
  todayISO,
  totalBalance,
  uid,
  useHisab,
  type Account,
  type AccountType,
  type Bill,
  type Category,
  type Goal,
  type HisabData,
  type Transaction,
} from '../store';
import { colors, formatINR } from '../theme';
import type { UpiPayRequest } from '../upi';

/**
 * MoreScreens — Accounts, Budgets, Bills, Goals, History, Reports.
 * Everything is derived from the shared store; no hard-coded figures.
 */

type ScreenProps = {
  onBack: () => void;
  onEditTransaction?: (tx: Transaction) => void;
  onPayUpi?: (request: UpiPayRequest) => void;
};
type ChipOption = { label: string; value: string };

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

const num = (v: unknown): number => {
  const n = typeof v === 'string' ? parseFloat(v) : Number(v);
  return Number.isFinite(n) ? n : 0;
};

const parseAmount = (s: string): number =>
  num(String(s).replace(/[^0-9.\-]/g, ''));

const cap = (s: string): string =>
  s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTH_SHORT = MONTH_NAMES.map((m) => m.slice(0, 3));

function monthLabel(key: string, short = false): string {
  const [y, m] = String(key).split('-').map((p) => parseInt(p, 10));
  if (!y || !m || m < 1 || m > 12) return String(key);
  return `${short ? MONTH_SHORT[m - 1] : MONTH_NAMES[m - 1]} ${y}`;
}

/** Last `count` calendar month keys, newest first, ending this month. */
function lastMonthKeys(count: number): string[] {
  const now = new Date();
  const keys: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
    );
  }
  return keys;
}

function safeMonthKey(iso: string): string {
  try {
    return monthKey(iso);
  } catch {
    return String(iso).slice(0, 7);
  }
}

function safeFormatDate(iso: string): string {
  try {
    return formatDate(iso) || iso;
  } catch {
    return iso;
  }
}

function safeCurrentMonthKey(): string {
  try {
    return currentMonthKey();
  } catch {
    return todayISO().slice(0, 7);
  }
}

function budgetAmountFor(data: HisabData, categoryId: string | null): number {
  return data.budgets.find((b) => b.categoryId === categoryId)?.amount ?? 0;
}

/** The overall monthly budget is the budget row with categoryId null. */
const overallBudgetAmount = (data: HisabData): number =>
  budgetAmountFor(data, null);

const categoryName = (data: HisabData, id: string): string =>
  categoryById(data, id)?.name ?? cap(String(id || 'Other'));

const accountName = (data: HisabData, id: string): string =>
  accountById(data, id)?.name ?? 'Account';


const txMonth = (tx: Transaction): string => safeMonthKey(String(tx.date ?? ''));

function spentInMonth(
  data: HisabData,
  key: string,
  categoryId?: string,
): number {
  return data.transactions
    .filter(
      (tx) =>
        tx.type === 'expense' &&
        txMonth(tx) === key &&
        (!categoryId || tx.categoryId === categoryId),
    )
    .reduce((sum, tx) => sum + num(tx.amount), 0);
}

function incomeInMonth(data: HisabData, key: string): number {
  return data.transactions
    .filter((tx) => tx.type === 'income' && txMonth(tx) === key)
    .reduce((sum, tx) => sum + num(tx.amount), 0);
}

/* ------------------------------------------------------------------ */
/* Shared local UI                                                     */
/* ------------------------------------------------------------------ */

function SubHeader({
  title,
  subtitle,
  onBack,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
}) {
  return (
    <View style={styles.subHeader}>
      <Pressable
        style={styles.backBtn}
        onPress={() => {
          feedback.select();
          onBack();
        }}
        accessibilityLabel="Go back"
      >
        <Ionicons name="chevron-back" size={20} color={colors.ink} />
      </Pressable>
      <View style={styles.subHeaderText}>
        <Text style={styles.subTitle}>{title}</Text>
        {subtitle ? <Text style={styles.subSubtitle}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

function Btn({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <PrimaryButton label={label} onPress={onPress} disabled={disabled} tone="ink" />
  );
}

function Chips({
  label,
  options,
  value,
  onChange,
}: {
  label?: string;
  options: ChipOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View>
      {label ? <Text style={styles.chipLabel}>{label}</Text> : null}
      <ChipRow options={options} value={value} onChange={onChange} />
    </View>
  );
}

function Bar({ fraction, color }: { fraction: number; color?: string }) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0));
  return (
    <ProgressBar percent={clamped * 100} color={color ?? colors.blue} />
  );
}

function Empty({
  icon,
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  icon: string;
  title: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <EmptyState
      icon={icon as IconName}
      title={title}
      subtitle={subtitle}
      actionLabel={actionLabel}
      onAction={onAction}
    />
  );
}

function Section({ title }: { title: string }) {
  return <SectionTitle title={title} />;
}

function AddButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={styles.addBtn}
      onPress={() => {
        feedback.select();
        onPress();
      }}
    >
      <Ionicons name="add" size={18} color={colors.lime} />
      <Text style={styles.addBtnText}>{label}</Text>
    </Pressable>
  );
}

const ACCOUNT_COLORS: ChipOption[] = [
  { label: 'Blue', value: colors.blue },
  { label: 'Ink', value: colors.ink },
  { label: 'Lime', value: colors.lime },
  { label: 'Lavender', value: colors.lavender },
  { label: 'Green', value: colors.green },
];

const ACCOUNT_TYPES: ChipOption[] = [
  { label: 'Bank', value: 'Bank' },
  { label: 'Cash', value: 'Cash' },
  { label: 'UPI', value: 'UPI' },
  { label: 'Card', value: 'Card' },
];

function accountIcon(type: string): IconName {
  const t = String(type || '').toLowerCase();
  if (t.includes('cash')) return 'cash-outline';
  if (t.includes('card') || t.includes('credit')) return 'card-outline';
  if (t.includes('upi') || t.includes('phone')) return 'phone-portrait-outline';
  if (t.includes('wallet')) return 'wallet-outline';
  return 'business-outline';
}

/* ------------------------------------------------------------------ */
/* Accounts                                                            */
/* ------------------------------------------------------------------ */

export function AccountsScreen({ onBack }: ScreenProps) {
  const hisab = useHisab();
  const data = hisab.data;
  const accounts = data.accounts;
  const total = totalBalance(data);

  const [editing, setEditing] = useState<Account | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<string>('Bank');
  const [opening, setOpening] = useState('');
  const [color, setColor] = useState<string>(colors.blue);

  const [transferOpen, setTransferOpen] = useState(false);
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNote, setTransferNote] = useState('');

  const openAdd = () => {
    setEditing({ id: uid() } as Account);
    setIsNew(true);
    setName('');
    setType('Bank');
    setOpening('');
    setColor(colors.blue);
  };

  const openEdit = (account: Account) => {
    setEditing(account);
    setIsNew(false);
    setName(String(account.name ?? ''));
    setType(String(account.type ?? 'Bank'));
    setOpening(String(account.openingBalance));
    setColor(String(account.color ?? colors.blue));
  };

  const typeOptions = useMemo<ChipOption[]>(() => {
    if (ACCOUNT_TYPES.some((o) => o.value === type)) return ACCOUNT_TYPES;
    return [...ACCOUNT_TYPES, { label: cap(type), value: type }];
  }, [type]);

  const colorOptions = useMemo<ChipOption[]>(() => {
    if (ACCOUNT_COLORS.some((o) => o.value === color)) return ACCOUNT_COLORS;
    return [...ACCOUNT_COLORS, { label: 'Custom', value: color }];
  }, [color]);

  const save = () => {
    if (!editing) return;
    if (!name.trim()) {
      Alert.alert('Name needed', 'Give this account a name first.');
      return;
    }
    hisab.saveAccount({
      ...editing,
      id: editing.id ?? uid(),
      name: name.trim(),
      type: type as AccountType,
      openingBalance: parseAmount(opening),
      color,
    });
    feedback.success();
    setEditing(null);
  };

  const remove = () => {
    if (!editing || isNew) return;
    if (accounts.length <= 1) {
      Alert.alert('Keep one account', 'Hisab needs at least one account.');
      return;
    }
    const id = editing.id;
    confirmAction(
      'Delete account?',
      'This account will be removed. Its past transactions will remain in your hisab.',
      () => {
        hisab.deleteAccount(id);
        feedback.success();
        setEditing(null);
      },
    );
  };

  const openTransfer = () => {
    if (accounts.length < 2) {
      Alert.alert(
        'Add another account',
        'You need at least two accounts to transfer money between them.',
      );
      return;
    }
    setFromId(accounts[0].id);
    setToId(accounts[1].id);
    setTransferAmount('');
    setTransferNote('');
    setTransferOpen(true);
  };

  const doTransfer = () => {
    const amount = parseAmount(transferAmount);
    if (!fromId || !toId || fromId === toId) {
      Alert.alert('Pick two accounts', 'Choose different From and To accounts.');
      return;
    }
    if (amount <= 0) {
      Alert.alert('Amount needed', 'Enter an amount greater than zero.');
      return;
    }
    hisab.saveTransaction({
      id: uid(),
      type: 'transfer',
      amount,
      categoryId: 'other',
      accountId: fromId,
      toAccountId: toId,
      paymentMode: 'Other',
      note:
        transferNote.trim() ||
        `Transfer to ${accountName(data, toId)}`,
      date: todayISO(),
    });
    feedback.success();
    setTransferOpen(false);
  };

  const accountChips: ChipOption[] = accounts.map((a) => ({
    label: String(a.name ?? 'Account'),
    value: String(a.id),
  }));

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <SubHeader
        title="Accounts"
        subtitle="Bank, cash, UPI and cards"
        onBack={onBack}
      />

      <View style={styles.inkCard}>
        <Text style={styles.inkLabel}>Total balance</Text>
        <Text
          style={[
            styles.inkAmount,
            total < 0 && { color: '#FF8A8A' },
          ]}
        >
          {total < 0 ? '-' : ''}
          {formatINR(Math.abs(total))}
        </Text>
        <Text style={styles.inkSub}>
          Across {accounts.length}{' '}
          {accounts.length === 1 ? 'account' : 'accounts'}
        </Text>
      </View>

      {accounts.length === 0 ? (
        <Empty
          icon="wallet-outline"
          title="No accounts yet"
          subtitle="Add your bank, cash or UPI account to start tracking balances."
          actionLabel="Add account"
          onAction={openAdd}
        />
      ) : (
        <View style={styles.group}>
          {accounts.map((account, i) => {
            const balance = accountBalance(data, account.id);
            const bg = String(account.color ?? colors.lavender);
            const dark = bg === colors.lime || bg === colors.lavender;
            return (
              <Pressable
                key={String(account.id)}
                style={[
                  styles.row,
                  i === accounts.length - 1 && styles.rowLast,
                ]}
                onPress={() => openEdit(account)}
              >
                <View style={[styles.rowIcon, { backgroundColor: bg }]}>
                  <Ionicons
                    name={accountIcon(account.type)}
                    size={17}
                    color={dark ? colors.ink : '#FFFFFF'}
                  />
                </View>
                <View style={styles.rowMain}>
                  <Text style={styles.rowTitle}>{account.name}</Text>
                  <Text style={styles.rowSub}>{cap(String(account.type ?? 'Account'))}</Text>
                </View>
                <Text
                  style={[
                    styles.rowAmount,
                    balance < 0 && { color: colors.red },
                  ]}
                >
                  {balance < 0 ? '-' : ''}
                  {formatINR(Math.abs(balance))}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={colors.faint} />
              </Pressable>
            );
          })}
        </View>
      )}

      <AddButton label="Add account" onPress={openAdd} />
      <Pressable
        style={styles.secondaryBtn}
        onPress={() => {
          feedback.select();
          openTransfer();
        }}
      >
        <Ionicons name="swap-horizontal-outline" size={18} color={colors.ink} />
        <Text style={styles.secondaryBtnText}>Transfer between accounts</Text>
      </Pressable>

      <SheetModal
        visible={!!editing}
        title={isNew ? 'Add account' : 'Edit account'}
        onClose={() => setEditing(null)}
      >
        <Field
          label="Account name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. HDFC Savings"
        />
        <Chips label="Type" options={typeOptions} value={type} onChange={setType} />
        <Field
          label="Opening balance (₹)"
          value={opening}
          onChangeText={setOpening}
          placeholder="0"
          keyboardType="decimal-pad"
        />
        <Chips label="Colour" options={colorOptions} value={color} onChange={setColor} />
        <Btn label={isNew ? 'Add account' : 'Save changes'} onPress={save} />
        {!isNew ? (
          <Pressable style={styles.deleteBtn} onPress={remove}>
            <Ionicons name="trash-outline" size={16} color={colors.red} />
            <Text style={styles.deleteBtnText}>Delete account</Text>
          </Pressable>
        ) : null}
      </SheetModal>

      <SheetModal
        visible={transferOpen}
        title="Transfer money"
        onClose={() => setTransferOpen(false)}
      >
        <Chips label="From" options={accountChips} value={fromId} onChange={setFromId} />
        <Chips label="To" options={accountChips} value={toId} onChange={setToId} />
        <Field
          label="Amount (₹)"
          value={transferAmount}
          onChangeText={setTransferAmount}
          placeholder="0"
          keyboardType="decimal-pad"
        />
        <Field
          label="Note (optional)"
          value={transferNote}
          onChangeText={setTransferNote}
          placeholder="e.g. Moved to savings"
        />
        <Btn label="Transfer" onPress={doTransfer} />
      </SheetModal>
    </ScrollView>
  );
}

/* ------------------------------------------------------------------ */
/* Budgets                                                             */
/* ------------------------------------------------------------------ */

export function BudgetsScreen({ onBack }: ScreenProps) {
  const hisab = useHisab();
  const data = hisab.data;
  const month = safeCurrentMonthKey();
  const spent = spentInMonth(data, month);
  const overall = overallBudgetAmount(data);
  const overallFraction = overall > 0 ? spent / overall : 0;
  const overallOver = overall > 0 && spent > overall;

  const expenseCategories = data.categories.filter(
    (c) => c.kind !== 'income',
  );

  const [overallOpen, setOverallOpen] = useState(false);
  const [overallInput, setOverallInput] = useState('');
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catInput, setCatInput] = useState('');

  const saveOverall = () => {
    const amount = parseAmount(overallInput);
    if (amount < 0) {
      Alert.alert('Invalid amount', 'Enter a budget of zero or more.');
      return;
    }
    hisab.setBudget(null, amount);
    feedback.success();
    setOverallOpen(false);
  };

  const openCategory = (category: Category) => {
    setEditingCat(category);
    const current = budgetAmountFor(data, category.id);
    setCatInput(current > 0 ? String(current) : '');
  };

  const saveCategory = () => {
    if (!editingCat) return;
    const amount = parseAmount(catInput);
    if (amount < 0) {
      Alert.alert('Invalid amount', 'Enter a budget of zero or more.');
      return;
    }
    hisab.setBudget(editingCat.id, amount);
    feedback.success();
    setEditingCat(null);
  };

  const removeCategoryBudget = () => {
    if (!editingCat) return;
    hisab.setBudget(editingCat.id, 0);
    feedback.success();
    setEditingCat(null);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <SubHeader
        title="Budgets"
        subtitle={monthLabel(month)}
        onBack={onBack}
      />

      <Pressable
        style={styles.inkCard}
        onPress={() => {
          setOverallInput(overall > 0 ? String(overall) : '');
          setOverallOpen(true);
        }}
      >
        <View style={styles.cardTopRow}>
          <Text style={styles.inkLabel}>Monthly budget</Text>
          <View style={styles.cardTopRight}>
            {overall > 0 ? (
              <Mascot
                size={34}
                expression={overallOver ? 'worried' : 'celebrating'}
              />
            ) : null}
            <Ionicons name="pencil-outline" size={15} color={colors.lime} />
          </View>
        </View>
        {overall > 0 ? (
          <>
            <Text style={styles.inkAmount}>
              {formatINR(spent)}
              <Text style={styles.inkAmountSub}> of {formatINR(overall)}</Text>
            </Text>
            <View style={styles.barSpacer}>
              <Bar
                fraction={overallFraction}
                color={overallOver ? colors.red : colors.lime}
              />
            </View>
            <Text
              style={[
                styles.inkSub,
                overallOver && { color: '#FF8A8A', fontWeight: '800' },
              ]}
            >
              {Math.round(overallFraction * 100)}% used ·{' '}
              {overallOver
                ? `Over by ${formatINR(spent - overall)} · Hisu is worried`
                : `${formatINR(overall - spent)} remaining · Hisu approves`}
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.inkAmount}>{formatINR(spent)}</Text>
            <Text style={styles.inkSub}>
              Spent this month · Tap to set a monthly budget
            </Text>
          </>
        )}
      </Pressable>

      <Section title="Category budgets" />
      <Text style={styles.hint}>Tap any category to set or edit its budget.</Text>

      {expenseCategories.length === 0 ? (
        <Empty
          icon="pie-chart-outline"
          title="No expense categories"
          subtitle="Categories will appear here once they are set up."
        />
      ) : (
        <View style={styles.group}>
          {expenseCategories.map((category, i) => {
            const budget = budgetAmountFor(data, category.id);
            const catSpent = spentInMonth(data, month, category.id);
            const fraction = budget > 0 ? catSpent / budget : 0;
            const over = budget > 0 && catSpent > budget;
            return (
              <Pressable
                key={String(category.id)}
                style={[
                  styles.budgetRow,
                  i === expenseCategories.length - 1 && styles.rowLast,
                ]}
                onPress={() => openCategory(category)}
              >
                <View style={styles.budgetRowTop}>
                  <View
                    style={[
                      styles.rowIcon,
                      {
                        backgroundColor: String(
                          category.color ?? colors.lavender,
                        ),
                      },
                    ]}
                  >
                    <Ionicons
                      name={(category.icon || 'pricetag-outline') as IconName}
                      size={16}
                      color={colors.ink}
                    />
                  </View>
                  <View style={styles.rowMain}>
                    <Text style={styles.rowTitle}>{category.name}</Text>
                    <Text
                      style={[
                        styles.rowSub,
                        over && { color: colors.red, fontWeight: '800' },
                      ]}
                    >
                      {budget > 0
                        ? over
                          ? `Over by ${formatINR(catSpent - budget)}`
                          : `${formatINR(budget - catSpent)} left`
                        : catSpent > 0
                          ? 'No budget set'
                          : 'Tap to set budget'}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.rowAmount,
                      over && { color: colors.red },
                    ]}
                  >
                    {formatINR(catSpent)}
                    {budget > 0 ? (
                      <Text style={styles.rowAmountSub}>
                        {' / '}
                        {formatINR(budget)}
                      </Text>
                    ) : null}
                  </Text>
                </View>
                {budget > 0 ? (
                  <View style={styles.barSpacerSmall}>
                    <Bar
                      fraction={fraction}
                      color={over ? colors.red : colors.blue}
                    />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      )}

      <SheetModal
        visible={overallOpen}
        title="Monthly budget"
        onClose={() => setOverallOpen(false)}
      >
        <Field
          label="Budget for the month (₹)"
          value={overallInput}
          onChangeText={setOverallInput}
          placeholder="e.g. 30000"
          keyboardType="decimal-pad"
        />
        <Btn label="Save budget" onPress={saveOverall} />
        {overall > 0 ? (
          <Pressable
            style={styles.deleteBtn}
            onPress={() => {
              hisab.setBudget(null, 0);
              feedback.success();
              setOverallOpen(false);
            }}
          >
            <Text style={styles.deleteBtnText}>Remove monthly budget</Text>
          </Pressable>
        ) : null}
      </SheetModal>

      <SheetModal
        visible={!!editingCat}
        title={
          editingCat ? `${editingCat.name} budget` : 'Category budget'
        }
        onClose={() => setEditingCat(null)}
      >
        <Field
          label="Monthly budget (₹)"
          value={catInput}
          onChangeText={setCatInput}
          placeholder="e.g. 5000"
          keyboardType="decimal-pad"
        />
        <Btn label="Save budget" onPress={saveCategory} />
        {editingCat && budgetAmountFor(data, editingCat.id) > 0 ? (
          <Pressable style={styles.deleteBtn} onPress={removeCategoryBudget}>
            <Text style={styles.deleteBtnText}>Remove budget</Text>
          </Pressable>
        ) : null}
      </SheetModal>
    </ScrollView>
  );
}

/* ------------------------------------------------------------------ */
/* Bills & recurring                                                   */
/* ------------------------------------------------------------------ */

const BILL_FREQUENCIES: ChipOption[] = [
  { label: 'Weekly', value: 'weekly' },
  { label: 'Monthly', value: 'monthly' },
  { label: 'Yearly', value: 'yearly' },
];

export function BillsScreen({ onBack, onPayUpi }: ScreenProps) {
  const hisab = useHisab();
  const data = hisab.data;
  const bills = data.bills;
  const today = todayISO();

  const active = bills
    .filter((b) => b.active !== false)
    .sort((a, b) => String(a.nextDue ?? '').localeCompare(String(b.nextDue ?? '')));
  const inactive = bills.filter((b) => b.active === false);

  const [editing, setEditing] = useState<Bill | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [kind, setKind] = useState('bill');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [frequency, setFrequency] = useState('monthly');
  const [nextDue, setNextDue] = useState(today);
  const [isActive, setIsActive] = useState(true);

  const categoriesForKind = useMemo(() => {
    const wanted = kind === 'income' ? 'income' : 'expense';
    const filtered = data.categories.filter(
      (c) => c.kind === wanted || c.kind === 'both',
    );
    return filtered.length > 0 ? filtered : data.categories;
  }, [data, kind]);

  const openAdd = () => {
    setEditing({ id: uid() } as Bill);
    setIsNew(true);
    setName('');
    setAmount('');
    setKind('bill');
    setCategoryId(categoriesForKind[0]?.id ?? 'other');
    setAccountId(data.accounts[0]?.id ?? '');
    setFrequency('monthly');
    setNextDue(today);
    setIsActive(true);
  };

  const openEdit = (bill: Bill) => {
    setEditing(bill);
    setIsNew(false);
    setName(String(bill.name ?? ''));
    setAmount(String(num(bill.amount)));
    setKind(String(bill.kind ?? 'bill'));
    setCategoryId(String(bill.categoryId ?? 'other'));
    setAccountId(String(bill.accountId ?? data.accounts[0]?.id ?? ''));
    setFrequency(String(bill.frequency ?? 'monthly'));
    setNextDue(String(bill.nextDue ?? today));
    setIsActive(bill.active !== false);
  };

  const save = () => {
    if (!editing) return;
    if (!name.trim()) {
      Alert.alert('Name needed', 'Give this bill or income a name first.');
      return;
    }
    if (parseAmount(amount) <= 0) {
      Alert.alert('Amount needed', 'Enter an amount greater than zero.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDue.trim())) {
      Alert.alert('Check the date', 'Use the format YYYY-MM-DD, e.g. 2026-12-25.');
      return;
    }
    hisab.saveBill({
      ...editing,
      id: editing.id ?? uid(),
      name: name.trim(),
      amount: parseAmount(amount),
      kind: kind as Bill['kind'],
      categoryId: categoryId || 'other',
      accountId,
      frequency: frequency as Bill['frequency'],
      nextDue: nextDue.trim(),
      active: isActive,
    });
    feedback.success();
    setEditing(null);
  };

  const remove = () => {
    if (!editing || isNew) return;
    const id = editing.id;
    confirmAction(
      'Delete this entry?',
      'This recurring bill/income will be removed. Past transactions stay.',
      () => {
        hisab.deleteBill(id);
        feedback.success();
        setEditing(null);
      },
    );
  };

  const markPaid = (bill: Bill) => {
    hisab.markBillPaid(bill.id);
    feedback.success();
  };

  const renderBill = (bill: Bill, last: boolean) => {
    const overdue = bill.active !== false && String(bill.nextDue ?? '') < today;
    const isIncome = bill.kind === 'income';
    return (
      <Pressable
        key={String(bill.id)}
        style={[styles.billRow, last && styles.rowLast, overdue && styles.billOverdue]}
        onPress={() => openEdit(bill)}
      >
        <View style={styles.budgetRowTop}>
          <View
            style={[
              styles.rowIcon,
              { backgroundColor: isIncome ? colors.lime : colors.lavender },
            ]}
          >
            <Ionicons
              name={isIncome ? 'arrow-down-circle-outline' : 'receipt-outline'}
              size={17}
              color={colors.ink}
            />
          </View>
          <View style={styles.rowMain}>
            <Text style={styles.rowTitle}>{bill.name}</Text>
            <Text
              style={[
                styles.rowSub,
                overdue && { color: colors.red, fontWeight: '800' },
              ]}
            >
              {overdue ? 'Overdue · ' : 'Due '}
              {safeFormatDate(String(bill.nextDue ?? ''))} ·{' '}
              {cap(String(bill.frequency ?? 'monthly'))}
            </Text>
          </View>
          <Text
            style={[
              styles.rowAmount,
              isIncome && { color: '#3E8E0E' },
              overdue && { color: colors.red },
            ]}
          >
            {isIncome ? '+' : '-'}
            {formatINR(num(bill.amount))}
          </Text>
        </View>
        {bill.active !== false ? (
          <Pressable
            style={[styles.markBtn, overdue && styles.markBtnOverdue]}
            onPress={() => markPaid(bill)}
          >
            <Ionicons
              name="checkmark-circle-outline"
              size={16}
              color={overdue ? '#FFFFFF' : colors.ink}
            />
            <Text
              style={[
                styles.markBtnText,
                overdue && { color: '#FFFFFF' },
              ]}
            >
              {isIncome ? 'Mark received' : 'Mark paid'}
            </Text>
          </Pressable>
        ) : null}
        {bill.active !== false && !isIncome && onPayUpi ? (
          <Pressable
            style={styles.payUpiBtn}
            onPress={() =>
              onPayUpi({
                billId: bill.id,
                payeeName: bill.name,
                amount: num(bill.amount),
                note: bill.name,
                categoryId: bill.categoryId,
                accountId: bill.accountId,
              })
            }
          >
            <Ionicons name="qr-code-outline" size={16} color={colors.ink} />
            <Text style={styles.payUpiBtnText}>Pay via UPI</Text>
          </Pressable>
        ) : null}
      </Pressable>
    );
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <SubHeader
        title="Bills & Recurring"
        subtitle="Rent, subscriptions, salary and more"
        onBack={onBack}
      />

      {bills.length === 0 ? (
        <Empty
          icon="receipt-outline"
          title="No bills yet"
          subtitle="Add rent, subscriptions or regular income and Hisab will track due dates."
          actionLabel="Add bill or income"
          onAction={openAdd}
        />
      ) : (
        <>
          <Section title="Upcoming" />
          {active.length === 0 ? (
            <Text style={styles.hint}>Nothing active right now.</Text>
          ) : (
            <View style={styles.group}>
              {active.map((bill, i) => renderBill(bill, i === active.length - 1))}
            </View>
          )}
          {inactive.length > 0 ? (
            <>
              <Section title="Inactive" />
              <View style={styles.group}>
                {inactive.map((bill, i) =>
                  renderBill(bill, i === inactive.length - 1),
                )}
              </View>
            </>
          ) : null}
        </>
      )}

      <AddButton label="Add bill or income" onPress={openAdd} />

      <SheetModal
        visible={!!editing}
        title={isNew ? 'Add bill / income' : 'Edit bill / income'}
        onClose={() => setEditing(null)}
      >
        <Field
          label="Name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. House rent"
        />
        <Field
          label="Amount (₹)"
          value={amount}
          onChangeText={setAmount}
          placeholder="0"
          keyboardType="decimal-pad"
        />
        <Chips
          label="Kind"
          options={[
            { label: 'Bill', value: 'bill' },
            { label: 'Income', value: 'income' },
          ]}
          value={kind}
          onChange={(v) => {
            setKind(v);
            const wanted = v === 'income' ? 'income' : 'expense';
            const first = data.categories.find(
              (c) => c.kind === wanted || c.kind === 'both',
            );
            if (first) setCategoryId(first.id);
          }}
        />
        <Chips
          label="Category"
          options={categoriesForKind.map((c) => ({
            label: String(c.name ?? c.id),
            value: String(c.id),
          }))}
          value={categoryId}
          onChange={setCategoryId}
        />
        <Chips
          label="Account"
          options={data.accounts.map((a) => ({
            label: String(a.name ?? 'Account'),
            value: String(a.id),
          }))}
          value={accountId}
          onChange={setAccountId}
        />
        <Chips
          label="Frequency"
          options={
            BILL_FREQUENCIES.some((o) => o.value === frequency)
              ? BILL_FREQUENCIES
              : [...BILL_FREQUENCIES, { label: cap(frequency), value: frequency }]
          }
          value={frequency}
          onChange={setFrequency}
        />
        <Field
          label="Next due date (YYYY-MM-DD)"
          value={nextDue}
          onChangeText={setNextDue}
          placeholder={today}
        />
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Active</Text>
          <Switch
            value={isActive}
            onValueChange={(v) => {
              feedback.toggle();
              setIsActive(v);
            }}
            trackColor={{ false: '#D8D7DE', true: colors.ink }}
            thumbColor={isActive ? colors.lime : '#FFFFFF'}
          />
        </View>
        <Btn label={isNew ? 'Add entry' : 'Save changes'} onPress={save} />
        {!isNew ? (
          <Pressable style={styles.deleteBtn} onPress={remove}>
            <Ionicons name="trash-outline" size={16} color={colors.red} />
            <Text style={styles.deleteBtnText}>Delete entry</Text>
          </Pressable>
        ) : null}
      </SheetModal>
    </ScrollView>
  );
}

/* ------------------------------------------------------------------ */
/* Goals                                                               */
/* ------------------------------------------------------------------ */

const goalTarget = (g: Goal): number => g.target;
const goalSaved = (g: Goal): number => g.saved;

export function GoalsScreen({ onBack }: ScreenProps) {
  const hisab = useHisab();
  const data = hisab.data;
  const goals = data.goals;

  const [editing, setEditing] = useState<Goal | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [saved, setSaved] = useState('');
  const [deadline, setDeadline] = useState('');

  const [addingTo, setAddingTo] = useState<Goal | null>(null);
  const [addAmount, setAddAmount] = useState('');

  const openAdd = () => {
    setEditing({ id: uid() } as Goal);
    setIsNew(true);
    setName('');
    setTarget('');
    setSaved('');
    setDeadline('');
  };

  const openEdit = (goal: Goal) => {
    setEditing(goal);
    setIsNew(false);
    setName(String(goal.name ?? ''));
    setTarget(String(goalTarget(goal) || ''));
    setSaved(String(goalSaved(goal) || ''));
    setDeadline(String(goal.deadline ?? ''));
  };

  const save = () => {
    if (!editing) return;
    if (!name.trim()) {
      Alert.alert('Name needed', 'Give this goal a name first.');
      return;
    }
    if (parseAmount(target) <= 0) {
      Alert.alert('Target needed', 'Enter a target amount greater than zero.');
      return;
    }
    if (deadline.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(deadline.trim())) {
      Alert.alert('Check the date', 'Use the format YYYY-MM-DD, or leave it blank.');
      return;
    }
    const targetValue = parseAmount(target);
    const savedValue = Math.max(0, parseAmount(saved));
    hisab.saveGoal({
      ...editing,
      id: editing.id ?? uid(),
      name: name.trim(),
      target: targetValue,
      saved: savedValue,
      deadline: deadline.trim() || undefined,
    });
    feedback.success();
    setEditing(null);
  };

  const remove = () => {
    if (!editing || isNew) return;
    const id = editing.id;
    confirmAction('Delete goal?', 'This savings goal will be removed.', () => {
      hisab.deleteGoal(id);
      feedback.success();
      setEditing(null);
    });
  };

  const doAddMoney = () => {
    if (!addingTo) return;
    const amount = parseAmount(addAmount);
    if (amount <= 0) {
      Alert.alert('Amount needed', 'Enter an amount greater than zero.');
      return;
    }
    hisab.addToGoal(addingTo.id, amount);
    feedback.success();
    setAddingTo(null);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <SubHeader
        title="Goals"
        subtitle="Save towards what matters"
        onBack={onBack}
      />

      {goals.length === 0 ? (
        <Empty
          icon="flag-outline"
          title="No goals yet"
          subtitle="Set a target — a new phone, a trip, an emergency fund — and track your progress."
          actionLabel="Add goal"
          onAction={openAdd}
        />
      ) : (
        goals.map((goal, goalIndex) => {
          const targetValue = goalTarget(goal);
          const savedValue = goalSaved(goal);
          const fraction = targetValue > 0 ? savedValue / targetValue : 0;
          const completed = targetValue > 0 && savedValue >= targetValue;
          return (
            <View key={String(goal.id)} style={styles.goalCard}>
              <View style={styles.cardTopRow}>
                <Text style={styles.goalName}>{goal.name}</Text>
                {completed ? (
                  <View style={styles.completedWrap}>
                    {goals.findIndex(
                      (g) => g.target > 0 && g.saved >= g.target,
                    ) === goalIndex ? (
                      <Mascot size={36} expression="celebrating" />
                    ) : null}
                    <View style={styles.completedPill}>
                      <Ionicons name="checkmark" size={12} color={colors.ink} />
                      <Text style={styles.completedText}>Completed</Text>
                    </View>
                  </View>
                ) : (
                  <Text style={styles.goalPercent}>
                    {Math.min(100, Math.round(fraction * 100))}%
                  </Text>
                )}
              </View>
              <Text style={styles.goalAmounts}>
                {formatINR(savedValue)}
                <Text style={styles.goalAmountsSub}>
                  {' of '}
                  {formatINR(targetValue)}
                </Text>
              </Text>
              <View style={styles.barSpacerSmall}>
                <Bar
                  fraction={fraction}
                  color={completed ? colors.green : colors.blue}
                />
              </View>
              <Text style={styles.rowSub}>
                {completed
                  ? 'Target reached. Hisu is celebrating.'
                  : `${formatINR(Math.max(0, targetValue - savedValue))} to go`}
                {goal.deadline
                  ? ` · by ${safeFormatDate(String(goal.deadline))}`
                  : ''}
              </Text>
              <View style={styles.goalActions}>
                <Pressable
                  style={styles.goalAddBtn}
                  onPress={() => {
                    setAddingTo(goal);
                    setAddAmount('');
                  }}
                >
                  <Ionicons name="add" size={15} color={colors.lime} />
                  <Text style={styles.goalAddText}>Add money</Text>
                </Pressable>
                <Pressable
                  style={styles.goalEditBtn}
                  onPress={() => openEdit(goal)}
                >
                  <Ionicons name="pencil-outline" size={14} color={colors.ink} />
                  <Text style={styles.goalEditText}>Edit</Text>
                </Pressable>
              </View>
            </View>
          );
        })
      )}

      <AddButton label="Add goal" onPress={openAdd} />

      <SheetModal
        visible={!!addingTo}
        title={addingTo ? `Add money · ${addingTo.name}` : 'Add money'}
        onClose={() => setAddingTo(null)}
      >
        <Field
          label="Amount (₹)"
          value={addAmount}
          onChangeText={setAddAmount}
          placeholder="0"
          keyboardType="decimal-pad"
        />
        <Btn label="Add to goal" onPress={doAddMoney} />
      </SheetModal>

      <SheetModal
        visible={!!editing}
        title={isNew ? 'Add goal' : 'Edit goal'}
        onClose={() => setEditing(null)}
      >
        <Field
          label="Goal name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Emergency fund"
        />
        <Field
          label="Target amount (₹)"
          value={target}
          onChangeText={setTarget}
          placeholder="e.g. 50000"
          keyboardType="decimal-pad"
        />
        <Field
          label="Already saved (₹)"
          value={saved}
          onChangeText={setSaved}
          placeholder="0"
          keyboardType="decimal-pad"
        />
        <Field
          label="Deadline (optional, YYYY-MM-DD)"
          value={deadline}
          onChangeText={setDeadline}
          placeholder="e.g. 2027-03-31"
        />
        <Btn label={isNew ? 'Add goal' : 'Save changes'} onPress={save} />
        {!isNew ? (
          <Pressable style={styles.deleteBtn} onPress={remove}>
            <Ionicons name="trash-outline" size={16} color={colors.red} />
            <Text style={styles.deleteBtnText}>Delete goal</Text>
          </Pressable>
        ) : null}
      </SheetModal>
    </ScrollView>
  );
}

/* ------------------------------------------------------------------ */
/* History                                                             */
/* ------------------------------------------------------------------ */

export function HistoryScreen({ onBack, onEditTransaction }: ScreenProps) {
  const hisab = useHisab();
  const data = hisab.data;
  const transactions = data.transactions;

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const monthOptions = useMemo<ChipOption[]>(() => {
    const keys = Array.from(new Set(transactions.map(txMonth)))
      .filter(Boolean)
      .sort()
      .reverse()
      .slice(0, 6);
    return [
      { label: 'All months', value: 'all' },
      ...keys.map((k) => ({ label: monthLabel(k, true), value: k })),
    ];
  }, [transactions]);

  const categoryOptions = useMemo<ChipOption[]>(() => {
    const ids = Array.from(
      new Set(transactions.map((tx) => String(tx.categoryId ?? 'other'))),
    );
    return [
      { label: 'All categories', value: 'all' },
      ...ids.map((id) => ({ label: categoryName(data, id), value: id })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions
      .filter((tx) => typeFilter === 'all' || tx.type === typeFilter)
      .filter((tx) => monthFilter === 'all' || txMonth(tx) === monthFilter)
      .filter(
        (tx) =>
          categoryFilter === 'all' ||
          String(tx.categoryId ?? 'other') === categoryFilter,
      )
      .filter((tx) => {
        if (!q) return true;
        const haystack = [
          String(tx.note ?? ''),
          categoryName(data, String(tx.categoryId ?? '')),
          accountName(data, String(tx.accountId ?? '')),
          tx.toAccountId ? accountName(data, String(tx.toAccountId)) : '',
          String(num(tx.amount)),
          formatINR(num(tx.amount)),
          String(tx.paymentMode ?? ''),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) =>
        String(b.date ?? '').localeCompare(String(a.date ?? '')),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, query, typeFilter, monthFilter, categoryFilter]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') income += num(tx.amount);
      else if (tx.type === 'expense') expense += num(tx.amount);
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  const grouped = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of filtered) {
      const day = String(tx.date ?? '');
      const list = map.get(day) ?? [];
      list.push(tx);
      map.set(day, list);
    }
    return Array.from(map.entries()).map(([day, txs]) => {
      let net = 0;
      for (const tx of txs) {
        if (tx.type === 'income') net += num(tx.amount);
        else if (tx.type === 'expense') net -= num(tx.amount);
      }
      return { day, txs, net };
    });
  }, [filtered]);

  const txIcon = (tx: Transaction): IconName => {
    if (tx.type === 'transfer') return 'swap-horizontal-outline';
    const category = data.categories.find((c) => c.id === tx.categoryId);
    if (category?.icon) return category.icon as IconName;
    return tx.type === 'income'
      ? 'arrow-down-circle-outline'
      : 'arrow-up-circle-outline';
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <SubHeader
        title="History"
        subtitle="Search and filter every transaction"
        onBack={onBack}
      />

      <Field
        label="Search"
        value={query}
        onChangeText={setQuery}
        placeholder="Note, category, account or amount"
      />
      <Chips
        label="Type"
        options={[
          { label: 'All', value: 'all' },
          { label: 'Expense', value: 'expense' },
          { label: 'Income', value: 'income' },
          { label: 'Transfer', value: 'transfer' },
        ]}
        value={typeFilter}
        onChange={setTypeFilter}
      />
      <Chips
        label="Month"
        options={monthOptions}
        value={monthFilter}
        onChange={setMonthFilter}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipScroll}
      >
        <Chips
          label="Category"
          options={categoryOptions}
          value={categoryFilter}
          onChange={setCategoryFilter}
        />
      </ScrollView>

      <View style={styles.summaryStrip}>
        <View style={styles.summaryCell}>
          <Text style={styles.summaryLabel}>Income</Text>
          <Text style={[styles.summaryValue, { color: '#3E8E0E' }]}>
            {formatINR(summary.income)}
          </Text>
        </View>
        <View style={styles.summaryCell}>
          <Text style={styles.summaryLabel}>Expense</Text>
          <Text style={[styles.summaryValue, { color: colors.red }]}>
            {formatINR(summary.expense)}
          </Text>
        </View>
        <View style={styles.summaryCell}>
          <Text style={styles.summaryLabel}>Net</Text>
          <Text
            style={[
              styles.summaryValue,
              summary.net < 0 && { color: colors.red },
            ]}
          >
            {summary.net < 0 ? '-' : ''}
            {formatINR(Math.abs(summary.net))}
          </Text>
        </View>
      </View>

      {filtered.length === 0 ? (
        <Empty
          icon="time-outline"
          title="Nothing found"
          subtitle={
            data.transactions.length === 0
              ? 'No transactions yet. Add your first from the centre button.'
              : 'No transactions match these filters. Try clearing the search.'
          }
          actionLabel={data.transactions.length === 0 ? undefined : 'Clear filters'}
          onAction={
            data.transactions.length === 0
              ? undefined
              : () => {
                  setQuery('');
                  setTypeFilter('all');
                  setMonthFilter('all');
                  setCategoryFilter('all');
                }
          }
        />
      ) : (
        grouped.map(({ day, txs, net }) => (
          <View key={day || 'undated'}>
            <View style={styles.dayHeader}>
              <Text style={styles.dayTitle}>
                {day ? safeFormatDate(day) : 'No date'}
              </Text>
              <Text
                style={[
                  styles.dayNet,
                  net < 0 && { color: colors.red },
                  net > 0 && { color: '#3E8E0E' },
                ]}
              >
                {net > 0 ? '+' : net < 0 ? '-' : ''}
                {formatINR(Math.abs(net))}
              </Text>
            </View>
            <View style={styles.group}>
              {txs.map((tx, i) => {
                const isIncome = tx.type === 'income';
                const isTransfer = tx.type === 'transfer';
                const title =
                  String(tx.note ?? '').trim() ||
                  (isTransfer
                    ? `Transfer to ${accountName(data, String(tx.toAccountId ?? ''))}`
                    : categoryName(data, String(tx.categoryId ?? 'other')));
                return (
                  <Pressable
                    key={String(tx.id)}
                    style={[styles.row, i === txs.length - 1 && styles.rowLast]}
                    onPress={() => {
                      if (onEditTransaction) {
                        feedback.select();
                        onEditTransaction(tx as Transaction);
                      }
                    }}
                  >
                    <View
                      style={[
                        styles.rowIcon,
                        {
                          backgroundColor: isIncome
                            ? colors.lime
                            : isTransfer
                              ? colors.lavender
                              : '#EEEEF2',
                        },
                      ]}
                    >
                      <Ionicons
                        name={txIcon(tx)}
                        size={16}
                        color={colors.ink}
                      />
                    </View>
                    <View style={styles.rowMain}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {title}
                      </Text>
                      <Text style={styles.rowSub} numberOfLines={1}>
                        {categoryName(data, String(tx.categoryId ?? 'other'))}
                        {' · '}
                        {accountName(data, String(tx.accountId ?? ''))}
                        {isTransfer && tx.toAccountId
                          ? ` → ${accountName(data, String(tx.toAccountId))}`
                          : ''}
                        {tx.paymentMode ? ` · ${tx.paymentMode}` : ''}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.rowAmount,
                        isIncome && { color: '#3E8E0E' },
                        !isIncome && !isTransfer && { color: colors.red },
                      ]}
                    >
                      {isIncome ? '+' : isTransfer ? '' : '-'}
                      {formatINR(num(tx.amount))}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

/* ------------------------------------------------------------------ */
/* Reports + export / import                                           */
/* ------------------------------------------------------------------ */

function csvCell(value: unknown): string {
  const s = String(value ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function buildCSV(data: HisabData, txs: Transaction[]): string {
  const header = [
    'Date',
    'Type',
    'Category',
    'Account',
    'ToAccount',
    'Amount',
    'PaymentMode',
    'Note',
  ].join(',');
  const rows = [...txs]
    .sort((a, b) => String(a.date ?? '').localeCompare(String(b.date ?? '')))
    .map((tx) =>
      [
        csvCell(tx.date),
        csvCell(tx.type),
        csvCell(categoryName(data, String(tx.categoryId ?? 'other'))),
        csvCell(accountName(data, String(tx.accountId ?? ''))),
        csvCell(
          tx.toAccountId ? accountName(data, String(tx.toAccountId)) : '',
        ),
        csvCell(num(tx.amount)),
        csvCell(tx.paymentMode ?? ''),
        csvCell(tx.note ?? ''),
      ].join(','),
    );
  return [header, ...rows].join('\n');
}

/**
 * Export a text file on every platform without crashing:
 * web -> Blob download; native -> write to cache + system share sheet;
 * any failure -> plain-text Share fallback. Always reports via Alert.
 */
async function exportTextFile(
  filename: string,
  content: string,
  mimeType: string,
): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      const g: any = globalThis as any;
      const blob = new g.Blob([content], { type: mimeType });
      const url = g.URL.createObjectURL(blob);
      const anchor = g.document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      g.document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => g.URL.revokeObjectURL(url), 1000);
      feedback.success();
      Alert.alert('Export ready', `${filename} has been downloaded.`);
      return;
    }
    try {
      const file = new File(Paths.cache, filename);
      try {
        if (file.exists) file.delete();
      } catch {
        // stale file handling is best-effort
      }
      await file.write(content);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, {
          mimeType,
          dialogTitle: filename,
        });
        feedback.success();
        return;
      }
      throw new Error('Sharing unavailable');
    } catch {
      await Share.share({ title: filename, message: content });
      feedback.success();
    }
  } catch (error) {
    Alert.alert(
      'Export failed',
      'Could not export right now. Please try again.',
    );
  }
}

export function ReportsScreen({ onBack }: ScreenProps) {
  const hisab = useHisab();
  const data = hisab.data;
  const transactions = data.transactions;
  const accounts = data.accounts;

  const [month, setMonth] = useState(safeCurrentMonthKey());
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');

  const monthTxs = transactions.filter((tx) => txMonth(tx) === month);
  const income = incomeInMonth(data, month);
  const expense = spentInMonth(data, month);
  const net = income - expense;
  const savingsRate = income > 0 ? Math.round((net / income) * 100) : 0;

  const breakdown = useMemo(() => {
    const totals = new Map<string, number>();
    for (const tx of monthTxs) {
      if (tx.type !== 'expense') continue;
      const id = String(tx.categoryId ?? 'other');
      totals.set(id, (totals.get(id) ?? 0) + num(tx.amount));
    }
    return Array.from(totals.entries())
      .map(([id, total]) => ({ id, total }))
      .sort((a, b) => b.total - a.total);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, transactions]);

  const exportCSV = (scope: 'all' | 'month') => {
    const txs = scope === 'all' ? transactions : monthTxs;
    if (txs.length === 0) {
      Alert.alert('Nothing to export', 'There are no transactions in this range yet.');
      return;
    }
    void exportTextFile(
      scope === 'all' ? 'hisab-all.csv' : `hisab-${month}.csv`,
      buildCSV(data, txs),
      'text/csv',
    );
  };

  const exportBackup = () => {
    void exportTextFile('hisab-backup.json', hisab.exportData(), 'application/json');
  };

  const doImport = () => {
    const text = importText.trim();
    if (!text) {
      Alert.alert('Paste your backup', 'Paste the backup JSON first.');
      return;
    }
    if (!hisab.importData(text)) {
      Alert.alert(
        'Import failed',
        'This backup could not be read. Check that it came from Hisab.',
      );
      return;
    }
    feedback.success();
    setImportOpen(false);
    setImportText('');
    Alert.alert('Backup restored', 'Your hisab has been imported.');
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <SubHeader
        title="Reports"
        subtitle="Monthly summary and exports"
        onBack={onBack}
      />

      <Chips
        label="Month"
        options={lastMonthKeys(6).map((k) => ({
          label: monthLabel(k, true),
          value: k,
        }))}
        value={month}
        onChange={setMonth}
      />

      <View style={styles.inkCard}>
        <Text style={styles.inkLabel}>{monthLabel(month)} summary</Text>
        <Text
          style={[styles.inkAmount, net < 0 && { color: '#FF8A8A' }]}
        >
          {net < 0 ? '-' : ''}
          {formatINR(Math.abs(net))}
          <Text style={styles.inkAmountSub}> net</Text>
        </Text>
        <View style={styles.reportGrid}>
          <View style={styles.reportCell}>
            <Text style={styles.reportLabel}>Income</Text>
            <Text style={[styles.reportValue, { color: colors.lime }]}>
              {formatINR(income)}
            </Text>
          </View>
          <View style={styles.reportCell}>
            <Text style={styles.reportLabel}>Expense</Text>
            <Text style={[styles.reportValue, { color: '#FF8A8A' }]}>
              {formatINR(expense)}
            </Text>
          </View>
          <View style={styles.reportCell}>
            <Text style={styles.reportLabel}>Savings rate</Text>
            <Text style={styles.reportValue}>{savingsRate}%</Text>
          </View>
        </View>
      </View>

      <Pressable
        style={styles.shareHisabBtn}
        onPress={() => {
          feedback.select();
          Share.share({ message: HISU_SHARE_TEXT }).catch(() =>
            Alert.alert('Share Hisab', HISU_SHARE_TEXT),
          );
        }}
      >
        <Mascot size={34} />
        <Text style={styles.shareHisabText}>
          Share Hisab — let Hisu keep their hisab too
        </Text>
        <Ionicons name="share-outline" size={16} color={colors.ink} />
      </Pressable>

      <Section title="Spending by category" />
      {breakdown.length === 0 ? (
        <Text style={styles.hint}>No expenses recorded in {monthLabel(month)}.</Text>
      ) : (
        <View style={styles.group}>
          {breakdown.map((row, i) => {
            const category = data.categories.find((c) => c.id === row.id);
            const share = expense > 0 ? row.total / expense : 0;
            return (
              <View
                key={row.id}
                style={[
                  styles.budgetRow,
                  i === breakdown.length - 1 && styles.rowLast,
                ]}
              >
                <View style={styles.budgetRowTop}>
                  <View
                    style={[
                      styles.rowIcon,
                      {
                        backgroundColor: String(
                          category?.color ?? colors.lavender,
                        ),
                      },
                    ]}
                  >
                    <Ionicons
                      name={(category?.icon || 'pricetag-outline') as IconName}
                      size={16}
                      color={colors.ink}
                    />
                  </View>
                  <View style={styles.rowMain}>
                    <Text style={styles.rowTitle}>
                      {categoryName(data, row.id)}
                    </Text>
                    <Text style={styles.rowSub}>
                      {Math.round(share * 100)}% of spending
                    </Text>
                  </View>
                  <Text style={styles.rowAmount}>{formatINR(row.total)}</Text>
                </View>
                <View style={styles.barSpacerSmall}>
                  <Bar fraction={share} color={colors.blue} />
                </View>
              </View>
            );
          })}
        </View>
      )}

      <Section title="Account balances" />
      {accounts.length === 0 ? (
        <Text style={styles.hint}>No accounts yet.</Text>
      ) : (
        <View style={styles.group}>
          {accounts.map((account, i) => {
            const balance = accountBalance(data, account.id);
            return (
              <View
                key={String(account.id)}
                style={[styles.row, i === accounts.length - 1 && styles.rowLast]}
              >
                <View
                  style={[
                    styles.rowIcon,
                    {
                      backgroundColor: String(
                        account.color ?? colors.lavender,
                      ),
                    },
                  ]}
                >
                  <Ionicons
                    name={accountIcon(account.type)}
                    size={16}
                    color={colors.ink}
                  />
                </View>
                <View style={styles.rowMain}>
                  <Text style={styles.rowTitle}>{account.name}</Text>
                  <Text style={styles.rowSub}>
                    {cap(String(account.type ?? 'Account'))}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.rowAmount,
                    balance < 0 && { color: colors.red },
                  ]}
                >
                  {balance < 0 ? '-' : ''}
                  {formatINR(Math.abs(balance))}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      <Section title="Export & backup" />
      <View style={styles.group}>
        <Pressable
          style={styles.row}
          onPress={() => exportCSV('month')}
        >
          <View style={[styles.rowIcon, { backgroundColor: colors.lime }]}>
            <Ionicons name="download-outline" size={16} color={colors.ink} />
          </View>
          <View style={styles.rowMain}>
            <Text style={styles.rowTitle}>Export CSV · {monthLabel(month, true)}</Text>
            <Text style={styles.rowSub}>{monthTxs.length} transactions</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.faint} />
        </Pressable>
        <Pressable style={styles.row} onPress={() => exportCSV('all')}>
          <View style={[styles.rowIcon, { backgroundColor: colors.lavender }]}>
            <Ionicons name="documents-outline" size={16} color={colors.ink} />
          </View>
          <View style={styles.rowMain}>
            <Text style={styles.rowTitle}>Export CSV · All time</Text>
            <Text style={styles.rowSub}>{transactions.length} transactions</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.faint} />
        </Pressable>
        <Pressable style={styles.row} onPress={exportBackup}>
          <View style={[styles.rowIcon, { backgroundColor: colors.blue }]}>
            <Ionicons name="cloud-upload-outline" size={16} color="#FFFFFF" />
          </View>
          <View style={styles.rowMain}>
            <Text style={styles.rowTitle}>Export backup (JSON)</Text>
            <Text style={styles.rowSub}>Full hisab, for restore later</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.faint} />
        </Pressable>
        <Pressable
          style={[styles.row, styles.rowLast]}
          onPress={() => setImportOpen(true)}
        >
          <View style={[styles.rowIcon, { backgroundColor: colors.ink }]}>
            <Ionicons name="cloud-download-outline" size={16} color={colors.lime} />
          </View>
          <View style={styles.rowMain}>
            <Text style={styles.rowTitle}>Import backup</Text>
            <Text style={styles.rowSub}>Paste a Hisab backup JSON</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.faint} />
        </Pressable>
      </View>

      <SheetModal
        visible={importOpen}
        title="Import backup"
        onClose={() => setImportOpen(false)}
      >
        <Text style={styles.hint}>
          Paste your Hisab backup JSON below. This replaces the current data
          on this device.
        </Text>
        <Field
          label="Backup JSON"
          value={importText}
          onChangeText={setImportText}
          placeholder='{"accounts": [...], ...}'
          multiline
        />
        <Btn label="Import backup" onPress={doImport} />
      </SheetModal>
    </ScrollView>
  );
}

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 28 },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subHeaderText: { flex: 1 },
  subTitle: {
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: colors.text,
  },
  subSubtitle: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
    fontWeight: '600',
  },
  inkCard: {
    backgroundColor: colors.ink,
    borderRadius: 26,
    padding: 18,
    marginBottom: 14,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTopRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  completedWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shareHisabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: colors.lime,
    borderRadius: 20,
    paddingVertical: 11,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  shareHisabText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: colors.ink,
  },
  inkLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.65)',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  inkAmount: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.8,
    color: '#FFFFFF',
    marginTop: 6,
  },
  inkAmountSub: {
    fontSize: 15,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.65)',
  },
  inkSub: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.75)',
    marginTop: 8,
  },
  barSpacer: { marginTop: 14 },
  barSpacerSmall: { marginTop: 10 },
  group: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    overflow: 'hidden',
    marginBottom: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowLast: { borderBottomWidth: 0 },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowMain: { flex: 1 },
  rowTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  rowSub: { fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 2 },
  rowAmount: { fontSize: 14, fontWeight: '800', color: colors.text },
  rowAmountSub: { fontSize: 12, fontWeight: '700', color: colors.faint },
  budgetRow: {
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  budgetRowTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  billRow: {
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  billOverdue: { backgroundColor: 'rgba(224,49,49,0.05)' },
  payUpiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 8,
    marginLeft: 47,
    backgroundColor: colors.lavender,
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 13,
  },
  payUpiBtnText: { fontSize: 13, fontWeight: '800', color: colors.ink },
  markBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 11,
    marginLeft: 47,
    backgroundColor: colors.lime,
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 13,
  },
  markBtnOverdue: { backgroundColor: colors.red },
  markBtnText: { fontSize: 12, fontWeight: '800', color: colors.ink },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: colors.ink,
    borderRadius: 999,
    paddingVertical: 14,
    marginTop: 2,
    marginBottom: 11,
  },
  addBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingVertical: 14,
    marginBottom: 11,
  },
  secondaryBtnText: { fontSize: 14, fontWeight: '800', color: colors.ink },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    marginTop: 4,
  },
  deleteBtnText: { fontSize: 13, fontWeight: '800', color: colors.red },
  hint: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
    marginBottom: 11,
    lineHeight: 17,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  switchLabel: { fontSize: 14, fontWeight: '700', color: colors.text },
  goalCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    padding: 16,
    marginBottom: 12,
  },
  goalName: { fontSize: 15, fontWeight: '800', color: colors.text, flex: 1 },
  goalPercent: { fontSize: 14, fontWeight: '800', color: colors.blue },
  goalAmounts: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.text,
    marginTop: 6,
  },
  goalAmountsSub: { fontSize: 13, fontWeight: '700', color: colors.faint },
  completedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.lime,
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  completedText: { fontSize: 11, fontWeight: '800', color: colors.ink },
  goalActions: { flexDirection: 'row', gap: 9, marginTop: 13 },
  goalAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.ink,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  goalAddText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  goalEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EEEEF2',
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  goalEditText: { fontSize: 12, fontWeight: '800', color: colors.ink },
  chipScroll: { marginBottom: 4 },
  chipLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
    marginTop: 10,
    marginBottom: 7,
  },
  summaryStrip: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
    paddingVertical: 13,
    paddingHorizontal: 14,
    marginTop: 8,
    marginBottom: 14,
  },
  summaryCell: { flex: 1 },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  summaryValue: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
    marginTop: 3,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 2,
    marginBottom: 8,
  },
  dayTitle: { fontSize: 13, fontWeight: '800', color: colors.text },
  dayNet: { fontSize: 13, fontWeight: '800', color: colors.muted },
  reportGrid: { flexDirection: 'row', marginTop: 14, gap: 10 },
  reportCell: { flex: 1 },
  reportLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.6)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  reportValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 3,
  },
});
