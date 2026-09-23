import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Dimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { Text } from '../Text';

const ITEM_HEIGHT = 56;
const VISIBLE_ITEMS = 5;
const PICKER_HEIGHT = ITEM_HEIGHT * VISIBLE_ITEMS;
const { width: SCREEN_WIDTH } = Dimensions.get('window');

const MAX_HOURS = 10;
const MAX_MINUTES = 59;

interface Props {
  visible: boolean;
  onClose: () => void;
  onConfirm: (totalSeconds: number) => void;
}

function PickerColumn({
  items,
  selectedIndex,
  onSelect,
  maxValue,
  label,
}: {
  items: number[];
  selectedIndex: number;
  onSelect: (value: number) => void;
  maxValue: number;
  label: string;
}) {
  const scrollRef = useRef<ScrollView>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState('');

  const handleScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = e.nativeEvent.contentOffset.y;
      const index = Math.round(y / ITEM_HEIGHT);
      const clampedIndex = Math.max(0, Math.min(index, items.length - 1));
      onSelect(items[clampedIndex]);
    },
    [items, onSelect],
  );

  const handleTapCenter = () => {
    setEditText(String(items[selectedIndex]));
    setIsEditing(true);
  };

  const handleEditSubmit = () => {
    setIsEditing(false);
    const parsed = parseInt(editText, 10);
    if (isNaN(parsed) || parsed < 0) {
      onSelect(0);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    const clamped = Math.min(parsed, maxValue);
    const idx = items.indexOf(clamped);
    if (idx >= 0) {
      onSelect(clamped);
      scrollRef.current?.scrollTo({ y: idx * ITEM_HEIGHT, animated: true });
    }
  };

  // Scroll to selected on mount
  React.useEffect(() => {
    const idx = items.indexOf(items[selectedIndex]);
    if (idx >= 0) {
      setTimeout(() => {
        scrollRef.current?.scrollTo({ y: idx * ITEM_HEIGHT, animated: false });
      }, 50);
    }
  }, []);

  return (
    <View style={pickerStyles.column}>
      <Text style={pickerStyles.label}>{label}</Text>
      <View style={pickerStyles.pickerContainer}>
        {/* Highlight band */}
        <View style={pickerStyles.highlightBand} pointerEvents="none" />

        <ScrollView
          ref={scrollRef}
          style={pickerStyles.scrollView}
          contentContainerStyle={{
            paddingVertical: ITEM_HEIGHT * 2, // 2 items padding top/bottom
          }}
          showsVerticalScrollIndicator={false}
          snapToInterval={ITEM_HEIGHT}
          decelerationRate="fast"
          onMomentumScrollEnd={handleScrollEnd}
          onScrollEndDrag={handleScrollEnd}
        >
          {items.map((item, idx) => {
            const isSelected = idx === selectedIndex;
            return (
              <TouchableOpacity
                key={item}
                style={[pickerStyles.item, isSelected && pickerStyles.itemSelected]}
                onPress={() => {
                  if (isSelected) {
                    handleTapCenter();
                  } else {
                    onSelect(item);
                    scrollRef.current?.scrollTo({
                      y: idx * ITEM_HEIGHT,
                      animated: true,
                    });
                  }
                }}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    pickerStyles.itemText,
                    isSelected && pickerStyles.itemTextSelected,
                  ]}
                >
                  {String(item).padStart(2, '0')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Typing overlay */}
        {isEditing && (
          <View style={pickerStyles.editOverlay}>
            <TextInput
              style={pickerStyles.editInput}
              value={editText}
              onChangeText={setEditText}
              keyboardType="number-pad"
              maxLength={2}
              autoFocus
              selectTextOnFocus
              onBlur={handleEditSubmit}
              onSubmitEditing={handleEditSubmit}
            />
          </View>
        )}
      </View>
    </View>
  );
}

export function FocusDurationModal({ visible, onClose, onConfirm }: Props) {
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(30);

  const hourItems = Array.from({ length: MAX_HOURS + 1 }, (_, i) => i);
  const minuteItems = Array.from({ length: MAX_MINUTES + 1 }, (_, i) => i);

  const totalSeconds = hours * 3600 + minutes * 60;
  const isValid = totalSeconds > 0;

  const handleConfirm = () => {
    if (isValid) {
      onConfirm(totalSeconds);
      onClose();
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          {/* Title */}
          <Text style={styles.title}>SET FOCUS DURATION</Text>
          <Text style={styles.subtitle}>
            Choose how long to block tracked apps
          </Text>

          {/* Pickers */}
          <View style={styles.pickersRow}>
            <PickerColumn
              items={hourItems}
              selectedIndex={hours}
              onSelect={setHours}
              maxValue={MAX_HOURS}
              label="HOURS"
            />
            <View style={styles.colonContainer}>
              <Text style={styles.colon}>:</Text>
            </View>
            <PickerColumn
              items={minuteItems}
              selectedIndex={minutes}
              onSelect={setMinutes}
              maxValue={MAX_MINUTES}
              label="MINUTES"
            />
          </View>

          {/* Duration preview */}
          <View style={styles.previewContainer}>
            <Text style={styles.previewText}>
              {hours > 0 ? `${hours}h ` : ''}
              {minutes > 0 ? `${minutes}m` : hours > 0 ? '' : '0m'}
            </Text>
          </View>

          {/* Buttons */}
          <View style={styles.buttonsRow}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={onClose}
              activeOpacity={0.7}
            >
              <Text style={styles.cancelButtonText}>CANCEL</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.confirmButton, !isValid && styles.confirmButtonDisabled]}
              onPress={handleConfirm}
              disabled={!isValid}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.confirmButtonText,
                  !isValid && styles.confirmButtonTextDisabled,
                ]}
              >
                ⏱ START FOCUS
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const pickerStyles = StyleSheet.create({
  column: {
    flex: 1,
    alignItems: 'center',
  },
  label: {
    color: '#555555',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  pickerContainer: {
    height: PICKER_HEIGHT,
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  },
  highlightBand: {
    position: 'absolute',
    top: ITEM_HEIGHT * 2,
    left: 8,
    right: 8,
    height: ITEM_HEIGHT,
    backgroundColor: '#1E1E1E',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2A2A2A',
    zIndex: 0,
  },
  scrollView: {
    zIndex: 1,
  },
  item: {
    height: ITEM_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemSelected: {},
  itemText: {
    color: '#555555',
    fontSize: 28,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
  },
  itemTextSelected: {
    color: '#FFFFFF',
    fontWeight: '500',
    fontSize: 32,
  },
  editOverlay: {
    position: 'absolute',
    top: ITEM_HEIGHT * 2,
    left: 8,
    right: 8,
    height: ITEM_HEIGHT,
    backgroundColor: '#1A1A2E',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#4A90D9',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  editInput: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '500',
    textAlign: 'center',
    width: '100%',
    height: '100%',
    fontVariant: ['tabular-nums'],
  },
});

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#141414',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#222222',
    padding: 28,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 2,
    textAlign: 'center',
  },
  subtitle: {
    color: '#666666',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 24,
  },
  pickersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  colonContainer: {
    width: 24,
    alignItems: 'center',
    paddingTop: 20,
  },
  colon: {
    color: '#555555',
    fontSize: 32,
    fontWeight: '300',
  },
  previewContainer: {
    alignItems: 'center',
    marginBottom: 24,
    paddingVertical: 8,
    backgroundColor: '#1A1A1A',
    borderRadius: 8,
  },
  previewText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  buttonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#1C1C1C',
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  cancelButtonText: {
    color: '#888888',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  confirmButton: {
    flex: 2,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  confirmButtonDisabled: {
    backgroundColor: '#2A2A2A',
  },
  confirmButtonText: {
    color: '#000000',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  confirmButtonTextDisabled: {
    color: '#555555',
  },
});
