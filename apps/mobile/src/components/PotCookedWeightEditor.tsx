import React, { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import type { PotWithIngredients } from '../lib/api';
import { getPotSummary, parseCookedPotWeight } from '../lib/potPresentation';
import { COLORS, RADII, SPACE, TABULAR_NUMS, TOUCH_TARGET } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';
import { BottomSheetModal } from './ui/BottomSheetModal';
import { PrimaryButton } from './ui/PrimaryButton';
import { StatusBanner } from './ui/StatusBanner';

interface PotCookedWeightEditorProps {
  pot: PotWithIngredients | null;
  visible: boolean;
  saving: boolean;
  saveError: string | null;
  onClearError: () => void;
  onCancel: () => void;
  onDismissed: () => void;
  onSave: (grams: number | null) => void;
}

export function PotCookedWeightEditor({
  pot,
  visible,
  saving,
  saveError,
  onClearError,
  onCancel,
  onDismissed,
  onSave,
}: PotCookedWeightEditorProps) {
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const error = invalid ? 'Nhập số gram chín lớn hơn 0.' : saveError;

  useEffect(() => {
    if (pot) {
      setText(String(getPotSummary(pot).cookedGrams ?? '').replace('.', ','));
      setInvalid(false);
    }
  }, [pot]);

  if (!pot) {
    return <BottomSheetModal visible={false} onClose={onCancel}>{null}</BottomSheetModal>;
  }

  function handleSave() {
    const grams = parseCookedPotWeight(text);
    if (grams === undefined) {
      setInvalid(true);
      return;
    }
    Keyboard.dismiss();
    onSave(grams);
  }

  return (
    <BottomSheetModal
      title="Cân chín"
      visible={visible}
      busy={saving}
      onClose={onCancel}
      onDismissed={onDismissed}
      footer={(
        <>
          {error ? <StatusBanner variant="error" message={error} /> : null}
          <View style={styles.actions}>
            <PrimaryButton
              label="Hủy"
              onPress={onCancel}
              disabled={saving}
              variant="secondary"
              fullWidth={false}
              size="md"
              style={styles.action}
            />
            <PrimaryButton
              label="Lưu"
              onPress={handleSave}
              loading={saving}
              fullWidth={false}
              size="md"
              style={styles.action}
            />
          </View>
        </>
      )}
    >
      <Text style={TYPOGRAPHY.bodyStrong}>{pot.name}</Text>
      <Text style={TYPOGRAPHY.body}>Cân cả mẻ sau khi nấu để chia phần theo gram.</Text>
      <View style={[styles.inputWrap, invalid && styles.invalidInput]}>
        <TextInput
          accessibilityLabel="Tổng gram chín của cả nồi"
          autoFocus
          editable={!saving}
          keyboardType="decimal-pad"
          onChangeText={(value) => {
            setText(value);
            setInvalid(false);
            onClearError();
          }}
          placeholder="Ví dụ 900"
          placeholderTextColor={COLORS.inkSubtle}
          selectTextOnFocus
          style={[TYPOGRAPHY.bodyStrong, TABULAR_NUMS, styles.input]}
          value={text}
        />
        <Text style={TYPOGRAPHY.captionStrong}>g</Text>
      </View>
      <Text style={TYPOGRAPHY.caption}>Để trống rồi lưu để xóa số gram đã cân.</Text>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
    borderRadius: RADII.control,
    paddingHorizontal: SPACE.md,
    gap: SPACE.sm,
  },
  invalidInput: { borderColor: COLORS.danger },
  input: { flex: 1, minHeight: TOUCH_TARGET.min },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  action: { flexGrow: 1, flexBasis: '40%' },
});
