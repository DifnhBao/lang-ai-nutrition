import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { signOut } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { parseVietnameseQuantity } from '../shared/units';
import type { Food } from '../shared/schemas/domain';

interface ConnectionCheckScreenProps {
  userEmail: string;
  onBack?: () => void;
  onOpenDesignPreview?: () => void;
}

type FoodRow = Pick<
  Food,
  | 'id'
  | 'name_vi'
  | 'state'
  | 'kcal_per_100g'
  | 'protein_per_100g'
  | 'carb_per_100g'
  | 'fat_per_100g'
  | 'source'
>;

interface MatchRow {
  food_id: string;
  name_vi: string;
  state: string;
  score: number;
  trgm_sim: number;
}

export function ConnectionCheckScreen({
  userEmail,
  onBack,
  onOpenDesignPreview,
}: ConnectionCheckScreenProps) {
  const [foods, setFoods] = useState<FoodRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [matchResults, setMatchResults] = useState<MatchRow[] | null>(null);
  const [searching, setSearching] = useState(false);

  // Kiểm tra nhanh logic shared chạy ổn trên Metro
  const sharedCheck = parseVietnameseQuantity('lạng rưỡi');

  const loadFoods = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const { data, error } = await supabase
      .from('foods')
      .select(
        'id, name_vi, state, kcal_per_100g, protein_per_100g, carb_per_100g, fat_per_100g, source',
      )
      .order('name_vi', { ascending: true })
      .limit(100);

    if (error) {
      setErrorMsg(`Lỗi đọc bảng foods: ${error.message}`);
      setFoods([]);
    } else {
      setFoods((data ?? []) as FoodRow[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadFoods();
  }, [loadFoods]);

  const handleTestMatch = async () => {
    const trimmed = query.trim();
    if (!trimmed) {
      setMatchResults(null);
      return;
    }
    setSearching(true);
    setErrorMsg(null);
    const { data, error } = await supabase.rpc('match_foods', {
      q: trimmed,
      p_mode: 'trgm_only',
      p_k: 5,
    });
    if (error) {
      setErrorMsg(`Lỗi gọi match_foods: ${error.message}`);
      setMatchResults(null);
    } else {
      setMatchResults((data ?? []) as MatchRow[]);
    }
    setSearching(false);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>LẠNG — Kiểm tra kết nối M1</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            Đã đăng nhập: {userEmail}
          </Text>
        </View>
        <View style={styles.headerActions}>
          {onBack ? (
            <Pressable style={styles.backBtn} onPress={onBack}>
              <Text style={styles.backBtnText}>Quay lại</Text>
            </Pressable>
          ) : null}
          <Pressable style={styles.signOutBtn} onPress={() => void signOut()}>
            <Text style={styles.signOutText}>Đăng xuất</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.statusBox}>
        <Text style={styles.statusLine}>
          • Supabase foods: {loading ? 'Đang tải...' : `${foods.length} món`}
        </Text>
        <Text style={styles.statusLine}>
          • Shared units check: "lạng rưỡi" = {sharedCheck?.grams ?? '?'}g
        </Text>
        {__DEV__ && onOpenDesignPreview ? (
          <Pressable style={styles.previewBtn} onPress={onOpenDesignPreview}>
            <Text style={styles.previewBtnText}>Xem Prototype UI V2 (Phase 1) ›</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          placeholder="Thử match_foods: ba roi, dui ga, dau phu..."
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => void handleTestMatch()}
          returnKeyType="search"
        />
        <Pressable style={styles.searchBtn} onPress={() => void handleTestMatch()}>
          <Text style={styles.searchBtnText}>{searching ? '...' : 'Thử'}</Text>
        </Pressable>
      </View>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      {matchResults && (
        <View style={styles.matchBox}>
          <View style={styles.matchHeader}>
            <Text style={styles.matchTitle}>
              Kết quả match_foods("{query.trim()}"): {matchResults.length}
            </Text>
            <Pressable onPress={() => setMatchResults(null)}>
              <Text style={styles.clearLink}>Đóng</Text>
            </Pressable>
          </View>
          {matchResults.length === 0 ? (
            <Text style={styles.emptyText}>Không có ứng viên khớp.</Text>
          ) : (
            matchResults.map((row) => (
              <Text key={row.food_id} style={styles.matchItem}>
                • {row.name_vi} [{row.state}] — sim {Number(row.trgm_sim).toFixed(2)}
              </Text>
            ))
          )}
        </View>
      )}

      <View style={styles.listHeader}>
        <Text style={styles.listTitle}>Danh sách thực phẩm từ Supabase</Text>
        <Pressable onPress={() => void loadFoods()}>
          <Text style={styles.reloadLink}>Tải lại</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#16A34A" />
        </View>
      ) : (
        <FlatList
          data={foods}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              Chưa có dữ liệu trong bảng foods (sẽ nạp 50–80 món ở Bước 1B).
            </Text>
          }
          renderItem={({ item }) => (
            <View style={styles.foodRow}>
              <View style={styles.foodTop}>
                <Text style={styles.foodName}>{item.name_vi}</Text>
                <Text style={styles.foodBadge}>
                  {item.state === 'raw'
                    ? 'Sống'
                    : item.state === 'cooked'
                      ? 'Chín'
                      : 'Khác'}
                </Text>
              </View>
              <Text style={styles.foodMeta}>
                {item.kcal_per_100g} kcal · P {item.protein_per_100g}g · C{' '}
                {item.carb_per_100g}g · F {item.fat_per_100g}g ({item.source})
              </Text>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerText: {
    flex: 1,
    marginRight: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#15803D',
  },
  subtitle: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#DCFCE7',
  },
  backBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
  signOutBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  signOutText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  statusBox: {
    margin: 16,
    marginBottom: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    gap: 4,
  },
  statusLine: {
    fontSize: 13,
    color: '#065F46',
    fontWeight: '600',
  },
  previewBtn: {
    marginTop: 6,
    backgroundColor: '#214E39',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  previewBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  searchRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  searchBtn: {
    backgroundColor: '#16A34A',
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  searchBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  errorBox: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
  },
  errorText: {
    fontSize: 13,
    color: '#991B1B',
  },
  matchBox: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  matchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  matchTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E40AF',
  },
  clearLink: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  matchItem: {
    fontSize: 13,
    color: '#1E3A8A',
    marginTop: 2,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  listTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  reloadLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#16A34A',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 8,
  },
  emptyText: {
    textAlign: 'center',
    color: '#64748B',
    fontSize: 13,
    marginTop: 12,
  },
  foodRow: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  foodTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  foodName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
  },
  foodBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  foodMeta: {
    fontSize: 12,
    color: '#475569',
  },
});
