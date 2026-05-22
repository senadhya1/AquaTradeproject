import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Modal,
  TextInput, SafeAreaView, StatusBar,
} from 'react-native';
import API_CONFIG from '../config';

const API_URL = API_CONFIG.BASE_URL;

export default function OperationsScreen({ route }) {
  const user = route?.params?.user || null;
  const [opsSubTab, setOpsSubTab] = useState('expenses');
  const [trips, setTrips] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [startDate, setStartDate] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [endDate, setEndDate] = useState(new Date());
  const [expandedTripId, setExpandedTripId] = useState(null);
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);
  const [showAddRevenueModal, setShowAddRevenueModal] = useState(false);
  const [showViewRevenuesModal, setShowViewRevenuesModal] = useState(false);
  const [expenseCategory, setExpenseCategory] = useState('fuel');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseNote, setExpenseNote] = useState('');
  const [expenseTripName, setExpenseTripName] = useState('');
  const [costItems, setCostItems] = useState([]);
  const [expenseModalDate, setExpenseModalDate] = useState(new Date());
  const [revenueModalDate, setRevenueModalDate] = useState(new Date());
  const [showRevenueDatePicker, setShowRevenueDatePicker] = useState(false);
  const [revenueAmount, setRevenueAmount] = useState('');
  const [revenueNote, setRevenueNote] = useState('');
  const [revenueTripName, setRevenueTripName] = useState('');
  const [userRevenues, setUserRevenues] = useState([]);
  const [loadingRevenues, setLoadingRevenues] = useState(false);

  const categoryColors = {
    fuel: '#ef4444',
    equipment: '#1a7fc4',
    ice_storage: '#06b6d4',
    crew: '#7c3aed',
    repair: '#d97706',
    other: '#6b7280',
  };

  const categoryLabels = {
    fuel: 'Fuel',
    equipment: 'Equipment',
    ice_storage: 'Ice & Storage',
    crew: 'Crew',
    repair: 'Repair',
    other: 'Other',
  };

  const monthLabel = currentMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' });

  useEffect(() => {
    if (user?.id) {
      const monthStart = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1);
      const monthEnd = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0);
      setStartDate(monthStart);
      setEndDate(monthEnd);
      fetchOperationsData(monthStart, monthEnd);
    }
  }, [user, currentMonth]);

  const fetchOperationsData = async (start = startDate, end = endDate) => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const startStr = start.toISOString().split('T')[0];
      const endStr = end.toISOString().split('T')[0];
      console.log(`📅 Fetching expenses from ${startStr} to ${endStr} for user ${user.id}`);

      // Fetch summary for the selected range so the hero card can display accurate values
      try {
        const summaryRes = await fetch(`${API_URL}/api/operations/summary/${user.id}?startDate=${startStr}&endDate=${endStr}`);
        if (summaryRes.ok) {
          const sdata = await summaryRes.json();
          console.log('📊 Summary:', sdata.summary);
          setSummary(sdata.summary || null);
        } else {
          console.warn('Summary fetch did not return OK');
          setSummary(null);
        }
      } catch (e) {
        console.error('Failed to fetch summary:', e);
        setSummary(null);
      }

      // Prefer the query-style endpoint for expenses
      let expensesRes = await fetch(`${API_URL}/api/expenses?userId=${user.id}&startDate=${startStr}&endDate=${endStr}`);

      // Fallback to path-style if the first endpoint does not respond OK
      if (!expensesRes.ok) {
        console.warn('Primary expenses endpoint failed, trying path-style fallback');
        try {
          expensesRes = await fetch(`${API_URL}/api/expenses/${user.id}?startDate=${startStr}&endDate=${endStr}`);
        } catch (e) {
          console.error('Fallback expenses fetch failed:', e);
        }
      }

      if (expensesRes && expensesRes.ok) {
        const data = await expensesRes.json();
        console.log('💰 Expenses:', data.expenses);
        if (data && data.expenses && data.expenses.length > 0) {
          // Group expenses by trip_name and date
          const expensesByTrip = {};
          data.expenses.forEach(exp => {
            const tripKey = `${exp.trip_name}|${exp.expense_date}`;
            if (!expensesByTrip[tripKey]) {
              expensesByTrip[tripKey] = {
                id: Date.now() + Math.random(),
                trip_date: exp.expense_date,
                trip_name: exp.trip_name || 'Trip',
                total_expenses: 0,
                expenses: [],
              };
            }
            expensesByTrip[tripKey].total_expenses += parseFloat(exp.amount);
            expensesByTrip[tripKey].expenses.push(exp);
          });
          const formattedTrips = Object.values(expensesByTrip).sort((a, b) => new Date(b.trip_date) - new Date(a.trip_date));
          console.log('🔗 Formatted trips from expenses:', formattedTrips);
          setTrips(formattedTrips);
        } else {
          setTrips([]);
        }
      } else {
        // If fetch failed or returned no data, log response for debugging and clear trips
        try {
          const txt = expensesRes ? await expensesRes.text() : 'no response';
          console.warn('Expenses fetch did not return OK. Response:', txt);
        } catch (e) {
          console.warn('Could not read expenses response text', e);
        }
        setTrips([]);
      }
    } catch (err) {
      console.error('Failed to fetch operations data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePreviousMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  };

  const handleExpandTrip = (tripId) => {
    setExpandedTripId(expandedTripId === tripId ? null : tripId);
  };

  const handleAddCostItem = () => {
    if (!expenseAmount || isNaN(expenseAmount)) {
      Alert.alert('Invalid', 'Please enter a valid amount');
      return;
    }
    const newItem = {
      id: Date.now(),
      category: expenseCategory,
      amount: parseFloat(expenseAmount),
      notes: expenseNote,
    };
    setCostItems([...costItems, newItem]);
    setExpenseAmount('');
    setExpenseNote('');
    setExpenseCategory('fuel');
  };

  const handleSaveRevenue = async () => {
    if (!revenueAmount || isNaN(revenueAmount)) {
      Alert.alert('Invalid', 'Please enter a valid revenue amount');
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/revenue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user.id,
          amount: parseFloat(revenueAmount),
          revenue_date: revenueModalDate.toISOString().split('T')[0],
          trip_name: revenueTripName,
          notes: revenueNote || null,
        }),
      });

      if (res.ok) {
        Alert.alert('Success', 'Revenue added successfully');
        setShowAddRevenueModal(false);
        setRevenueAmount('');
        setRevenueNote('');
        setRevenueTripName('');
        fetchOperationsData(startDate, endDate);
        // Refresh the revenues list so the View Revenues modal shows the new entry (fetch all)
        fetchUserRevenues(user?.id, null, null);
      } else {
        const txt = await res.text();
        console.warn('Save revenue failed:', txt);
        Alert.alert('Error', 'Failed to save revenue');
      }
    } catch (err) {
      console.error('Failed to save revenue:', err);
      Alert.alert('Error', 'Failed to save revenue');
    }
  };

  const handleRemoveCostItem = (itemId) => {
    setCostItems(costItems.filter(item => item.id !== itemId));
  };

  const fetchUserRevenues = async (userId, start = null, end = null) => {
    if (!userId) return;
    setLoadingRevenues(true);
    try {
      // If start/end not provided, fetch all revenues for the user
      let url = `${API_URL}/api/revenue?userId=${userId}`;
      if (start && end) {
        const startStr = start.toISOString().split('T')[0];
        const endStr = end.toISOString().split('T')[0];
        url += `&startDate=${startStr}&endDate=${endStr}`;
      }
      const res = await fetch(url);
      console.log('fetchUserRevenues status:', res.status);
      if (res.ok) {
        const data = await res.json();
        console.log('fetchUserRevenues data:', data);
        setUserRevenues(data.revenues || []);
      } else {
        try { const txt = await res.text(); console.warn('fetchUserRevenues failed response:', txt); } catch(e){}
        setUserRevenues([]);
      }
    } catch (err) {
      console.error('Failed to fetch revenues:', err);
      setUserRevenues([]);
    } finally {
      setLoadingRevenues(false);
    }
  };

  const handleSaveAllExpenses = async () => {
    if (!expenseTripName || costItems.length === 0) {
      Alert.alert('Invalid', 'Please enter a trip name and add cost items');
      return;
    }

    try {
      const promises = costItems.map(item =>
        fetch(`${API_URL}/api/expenses`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: user.id,
            category: item.category,
            amount: item.amount,
            expense_date: expenseModalDate.toISOString().split('T')[0],
            trip_name: expenseTripName,
            notes: item.notes || null,
          }),
        })
      );

      await Promise.all(promises);
      Alert.alert('Success', 'Expenses added successfully');
      setCostItems([]);
      setShowAddExpenseModal(false);
      setExpenseTripName('');
      setExpenseModalDate(new Date());
      setExpenseAmount('');
      setExpenseNote('');
      fetchOperationsData(startDate, endDate);
    } catch (err) {
      Alert.alert('Error', 'Failed to save expenses');
      console.error(err);
    }
  };

  const calculateTotalExpenses = () => {
    return trips.reduce((sum, trip) => sum + (trip.total_expenses || 0), 0);
  };

  const ExpensesTab = () => (
    <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>
      {loading ? (
        <Text style={s.loadingText}>Loading expenses data...</Text>
      ) : (
        <>
          <View style={[s.totalExpensesCard, { backgroundColor: '#1a7fc4' }] }>
            <Text style={[s.totalExpensesLabel, { color: '#dbefff' }]}>Net profit · Selected Range</Text>
            <Text style={[s.totalExpensesValue, { color: '#fff' }]}>Rs {(summary?.net_profit || 0).toLocaleString()}</Text>
            <Text style={[s.totalExpensesPercent, { color: '#dbefff' }]}>{(summary?.profit_margin ?? 0)}% margin</Text>

            <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
              <View style={[s.smallStat, { backgroundColor: '#e7f3ff' }]}>
                <Text style={[s.smallStatLabel, { color: '#1a7fc4' }]}>Revenue</Text>
                <Text style={[s.smallStatValue, { color: '#fff', color: '#fff' }]}>{'Rs ' + ((summary?.revenue ?? 0).toLocaleString())}</Text>
              </View>
              <View style={[s.smallStat, { backgroundColor: '#e7f3ff' }]}>
                <Text style={[s.smallStatLabel, { color: '#1a7fc4' }]}>Costs</Text>
                <Text style={[s.smallStatValue, { color: '#fff', color: '#fff' }]}>{'Rs ' + ((summary?.expenses ?? calculateTotalExpenses()).toLocaleString())}</Text>
              </View>
            </View>
          </View>

          <View style={[s.summaryMiniRowCentered, { gap: 12 }]}>
            <TouchableOpacity
              style={s.addRevenueMainBtn}
              onPress={() => {
                setShowAddRevenueModal(true);
                setRevenueModalDate(new Date());
                setRevenueTripName('');
                setRevenueAmount('');
                setRevenueNote('');
              }}
            >
              <Text style={s.addRevenueMainBtnText}>+ Add revenue</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={s.viewRevenuesBtn}
              onPress={() => {
                setShowViewRevenuesModal(true);
                // fetch all revenues (no date filter) so older records are included
                fetchUserRevenues(user?.id, null, null);
              }}
            >
              <Text style={s.viewRevenuesBtnText}>View revenues</Text>
            </TouchableOpacity>
          </View>

          <Text style={s.byDateLabel}>By Date</Text>
          {trips.length > 0 ? (
            trips.map((trip) => {
              const isExpanded = expandedTripId === trip.id;
              const tripDate = new Date(trip.trip_date);
              const dayNum = String(tripDate.getDate()).padStart(2, '0');
              const monthStr = tripDate.toLocaleString('en-US', { month: 'short' }).toUpperCase();
              
              return (
                <View key={trip.id} style={s.tripCard}>
                  <TouchableOpacity
                    style={s.tripCardHeader}
                    onPress={() => handleExpandTrip(trip.id)}
                  >
                    <View style={s.tripDateBadge}>
                      <Text style={s.tripDateDay}>{dayNum}</Text>
                      <Text style={s.tripDateMonth}>{monthStr}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.tripName}>{trip.trip_name}</Text>
                      <Text style={s.tripExpensesCount}>{trip.expenses?.length || 0} expenses</Text>
                    </View>
                    <Text style={s.tripExpenseAmount}>Rs {trip.total_expenses?.toLocaleString() || 0}</Text>
                    <Text style={s.expandIcon}>{isExpanded ? '▼' : '>'}</Text>
                  </TouchableOpacity>

                  {isExpanded && trip.expenses && trip.expenses.length > 0 && (
                    <View style={s.tripDetailsContainer}>
                      {trip.expenses.map((expense, idx) => (
                        <View key={idx} style={s.expenseItem}>
                          <View style={[s.expenseCategoryIcon, { backgroundColor: categoryColors[expense.category] || '#6b7280' }]}>
                            <Text style={s.expenseCategoryIconText}>
                              {expense.category === 'fuel' ? '⛽' : 
                               expense.category === 'ice_storage' ? '🧊' : 
                               expense.category === 'crew' ? '👥' : 
                               expense.category === 'equipment' ? '🔧' : 
                               expense.category === 'repair' ? '🔨' : '📦'}
                            </Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={s.expenseCategoryLabel}>{categoryLabels[expense.category] || expense.category}</Text>
                            {expense.notes && <Text style={s.expenseNote}>{expense.notes}</Text>}
                          </View>
                          <Text style={s.expenseAmount}>Rs {expense.amount?.toLocaleString() || 0}</Text>
                        </View>
                      ))}
                      
                      {/* Revenue, Costs, Profit Summary Row */}
                      <View style={s.tripSummaryRow}>
                        <View style={s.tripSummaryBlock}>
                          <Text style={s.tripSummaryLabel}>REVENUE</Text>
                          <Text style={s.tripSummaryValue}>Rs 35,200</Text>
                        </View>
                        <View style={s.tripSummaryBlock}>
                          <Text style={s.tripSummaryLabel}>COSTS</Text>
                          <Text style={[s.tripSummaryValue, { color: '#ef4444' }]}>Rs 13,050</Text>
                        </View>
                        <View style={s.tripSummaryBlock}>
                          <Text style={s.tripSummaryLabel}>PROFIT</Text>
                          <Text style={[s.tripSummaryValue, { color: '#17a97a' }]}>-Rs 21,250</Text>
                        </View>
                        <TouchableOpacity
                          style={s.addCostButton}
                          onPress={() => {
                            setShowAddExpenseModal(true);
                            setExpenseModalDate(new Date(trip.trip_date));
                            setExpenseTripName(trip.trip_name || '');
                            setCostItems([]);
                          }}
                        >
                          <Text style={s.addCostButtonText}>+ Add cost</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={s.addRevenueButton}
                          onPress={() => {
                            setShowAddRevenueModal(true);
                            setRevenueModalDate(new Date(trip.trip_date));
                            setRevenueTripName(trip.trip_name || '');
                            setRevenueAmount('');
                            setRevenueNote('');
                          }}
                        >
                          <Text style={s.addRevenueButtonText}>+ Add revenue</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </View>
              );
            })
          ) : (
            <Text style={s.noDataText}>No expenses found</Text>
          )}
          <View style={{ height: 30 }} />
        </>
      )}
    </ScrollView>
  );

  return (
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#f0f4f8" />
      
      <View style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.opsTitle}>Operations</Text>
          <Text style={s.opsSubtitle}>{monthLabel}</Text>
        </View>
        <View style={s.monthNavContainer}>
          <TouchableOpacity style={s.monthNavButton} onPress={handlePreviousMonth}>
            <Text style={s.monthNavArrow}>‹</Text>
          </TouchableOpacity>
          <Text style={s.monthDisplay}>{currentMonth.toLocaleString('en-US', { month: 'short', year: 'numeric' })}</Text>
          <TouchableOpacity style={s.monthNavButton} onPress={handleNextMonth}>
            <Text style={s.monthNavArrow}>›</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={s.subNavigation}>
        <TouchableOpacity
          style={[s.subTab, opsSubTab === 'expenses' && s.subTabActive]}
          onPress={() => setOpsSubTab('expenses')}
        >
          <Text style={[s.subTabText, opsSubTab === 'expenses' && s.subTabTextActive]}>Expenses</Text>
        </TouchableOpacity>
        {opsSubTab === 'expenses' && (
          <TouchableOpacity
            style={s.addExpenseBtn}
            onPress={() => {
              setShowAddExpenseModal(true);
              setExpenseModalDate(new Date());
              setExpenseTripName('');
              setCostItems([]);
            }}
          >
            <Text style={s.addExpenseText}>+ Add</Text>
          </TouchableOpacity>
        )}
      </View>

      <ExpensesTab />

      {/* Add Expense Modal */}
      <Modal visible={showAddExpenseModal} transparent animationType="slide">
        <View style={s.modalOverlay}>
          <View style={s.addExpenseModal}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Add Expenses</Text>
              <TouchableOpacity onPress={() => {
                setShowAddExpenseModal(false);
                setCostItems([]);
                setExpenseTripName('');
              }}>
                <Text style={s.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={true} nestedScrollEnabled={true}>
              <Text style={s.dateLabel}>DATE & TRIP NAME</Text>
              <View style={s.dateInputRow}>
                <Text style={s.dateInput}>{expenseModalDate.toLocaleDateString('en-GB')}</Text>
                <TextInput
                  style={s.tripNameInput}
                  placeholder="Trip name (e.g. Deep sea - Tuna run)"
                  value={expenseTripName}
                  onChangeText={setExpenseTripName}
                  placeholderTextColor="#9aa8b4"
                />
              </View>

              <Text style={s.categoryLabel}>ADD COST ITEM</Text>
              <View style={s.categoryGrid}>
                {Object.entries(categoryLabels).map(([key, label]) => (
                  <TouchableOpacity
                    key={key}
                    onPress={() => setExpenseCategory(key)}
                    style={[s.categoryOption, expenseCategory === key && s.categoryOptionActive]}
                  >
                    <View style={[s.categoryDot, { backgroundColor: categoryColors[key] }]} />
                    <Text style={s.categoryOptionText}>{label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={s.amountLabel}>Rs 0</Text>
              <TextInput
                style={s.amountInput}
                placeholder="0"
                keyboardType="decimal-pad"
                value={expenseAmount}
                onChangeText={setExpenseAmount}
              />

              <View style={s.quickAmountButtons}>
                {[500, 1000, 2500, 5000].map((val) => (
                  <TouchableOpacity
                    key={val}
                    style={s.quickAmountBtn}
                    onPress={() => setExpenseAmount(val.toString())}
                  >
                    <Text style={s.quickAmountText}>+{val}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={s.noteLabel}>NOTE (OPTIONAL)</Text>
              <TextInput
                style={s.noteInput}
                placeholder="e.g. 40L diesel from Negombo pump"
                value={expenseNote}
                onChangeText={setExpenseNote}
                multiline
              />

              <TouchableOpacity style={s.addCostToListBtn} onPress={handleAddCostItem}>
                <Text style={s.addCostToListBtnText}>+ Add this cost to list</Text>
              </TouchableOpacity>

              <Text style={s.costItemsLabel}>COST ITEMS ADDED ({costItems.length})</Text>
              {costItems.length > 0 ? (
                <View style={s.costItemsList}>
                  {costItems.map((item) => (
                    <View key={item.id} style={s.costItemRow}>
                      <View style={s.costItemContent}>
                        <Text style={s.costItemCategoryText}>{categoryLabels[item.category]}</Text>
                        {item.notes && <Text style={s.costItemNoteText}>{item.notes}</Text>}
                      </View>
                      <Text style={s.costItemAmountText}>Rs {item.amount.toLocaleString()}</Text>
                      <TouchableOpacity onPress={() => handleRemoveCostItem(item.id)}>
                        <Text style={s.costItemRemoveBtnText}>×</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={s.noCostItemsText}>No cost items added yet</Text>
              )}
            </ScrollView>

            <View style={{ paddingBottom: 8 }}>
              <TouchableOpacity
                style={[s.saveAllExpensesBtn, costItems.length === 0 && s.saveAllExpensesBtnDisabled]}
                onPress={handleSaveAllExpenses}
                disabled={costItems.length === 0}
              >
                <Text style={s.saveAllExpensesBtnText}>Save All Expenses</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Revenue Date Picker Modal */}
      <Modal visible={showRevenueDatePicker} transparent={false} animationType="slide" presentationStyle="fullScreen">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={[s.modalHeader, { paddingHorizontal: 18, paddingTop: 12 }]}> 
            <TouchableOpacity onPress={() => setShowRevenueDatePicker(false)}>
              <Text style={[s.modalClose, { fontSize: 22 }]}>‹</Text>
            </TouchableOpacity>
            <Text style={s.modalTitle}>Select Date</Text>
            <View style={{ width: 30 }} />
          </View>

          <ScrollView contentContainerStyle={{ padding: 18 }}>
            {[...Array(31)].map((_, i) => {
              const date = new Date(revenueModalDate.getFullYear(), revenueModalDate.getMonth(), i + 1);
              if (date.getMonth() !== revenueModalDate.getMonth()) return null;
              const isSelected = date.toDateString() === revenueModalDate.toDateString();
              const dateStr = date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });

              return (
                <TouchableOpacity
                  key={i}
                  style={[s.addCostToListBtn, isSelected && { backgroundColor: '#1a7fc4' }]}
                  onPress={() => { setRevenueModalDate(date); setShowRevenueDatePicker(false); }}
                >
                  <Text style={[s.addCostToListBtnText, isSelected && { color: '#fff' }]}>{dateStr}</Text>
                </TouchableOpacity>
              );
            })}

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12 }}>
              <TouchableOpacity style={s.monthNavButton} onPress={() => setRevenueModalDate(new Date(revenueModalDate.getFullYear(), revenueModalDate.getMonth() - 1, 1))}>
                <Text style={s.monthNavArrow}>‹</Text>
              </TouchableOpacity>
              <Text style={{ alignSelf: 'center', fontWeight: '700' }}>{revenueModalDate.toLocaleString('en-US', { month: 'long', year: 'numeric' })}</Text>
              <TouchableOpacity style={s.monthNavButton} onPress={() => setRevenueModalDate(new Date(revenueModalDate.getFullYear(), revenueModalDate.getMonth() + 1, 1))}>
                <Text style={s.monthNavArrow}>›</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Add Revenue Modal (full-screen) */}
      <Modal visible={showAddRevenueModal} transparent={false} animationType="slide" presentationStyle="fullScreen">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={[s.modalHeader, { paddingHorizontal: 18, paddingTop: 12 }]}> 
            <View style={{ width: 30 }} />
            <Text style={s.modalTitle}>Add Revenue</Text>
            <TouchableOpacity onPress={() => { setShowAddRevenueModal(false); setRevenueAmount(''); setRevenueNote(''); setRevenueTripName(''); }}>
              <Text style={[s.modalClose, { fontSize: 22 }]}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 18 }}>
            <Text style={s.dateLabel}>DATE & TRIP NAME</Text>
            <View style={s.dateInputRow}>
              <TouchableOpacity style={s.dateInput} onPress={() => setShowRevenueDatePicker(true)}>
                <Text>{revenueModalDate.toLocaleDateString('en-GB')}</Text>
              </TouchableOpacity>
              <TextInput
                style={s.tripNameInput}
                placeholder="Trip name (optional)"
                value={revenueTripName}
                onChangeText={setRevenueTripName}
                placeholderTextColor="#9aa8b4"
              />
            </View>

            <Text style={s.amountLabel}>Rs</Text>
            <TextInput
              style={s.amountInput}
              placeholder="0"
              keyboardType="decimal-pad"
              value={revenueAmount}
              onChangeText={setRevenueAmount}
            />

            <View style={s.quickAmountButtons}>
              {[500, 1000, 2500, 5000].map((val) => (
                <TouchableOpacity
                  key={val}
                  style={s.quickAmountBtn}
                  onPress={() => setRevenueAmount(val.toString())}
                >
                  <Text style={s.quickAmountText}>+{val}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={s.noteLabel}>NOTE (OPTIONAL)</Text>
            <TextInput
              style={s.noteInput}
              placeholder="e.g. Sale to Market X"
              value={revenueNote}
              onChangeText={setRevenueNote}
              multiline
            />

            <TouchableOpacity style={[s.saveAllExpensesBtn, !revenueAmount && s.saveAllExpensesBtnDisabled]} onPress={handleSaveRevenue} disabled={!revenueAmount}>
              <Text style={s.saveAllExpensesBtnText}>Save Revenue</Text>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>
      
      {/* View Revenues Modal */}
      <Modal visible={showViewRevenuesModal} transparent={false} animationType="slide" presentationStyle="fullScreen">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={[s.modalHeader, { paddingHorizontal: 18, paddingTop: 12 }]}> 
            <View style={{ width: 30 }} />
            <Text style={s.modalTitle}>Your Revenues</Text>
            <TouchableOpacity onPress={() => { setShowViewRevenuesModal(false); setUserRevenues([]); }}>
              <Text style={[s.modalClose, { fontSize: 22 }]}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 18 }}>
            {loadingRevenues ? (
              <Text style={s.loadingText}>Loading revenues...</Text>
            ) : userRevenues.length === 0 ? (
              <Text style={s.noDataText}>No revenues found</Text>
            ) : (
              userRevenues.map((r) => (
                <View key={r.id} style={s.revenueItem}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.revenueAmount}>Rs {parseFloat(r.amount).toLocaleString()}</Text>
                    <Text style={s.revenueTripName}>{r.trip_name || 'Trip'}</Text>
                    {r.notes ? <Text style={s.revenueNotes}>{r.notes}</Text> : null}
                  </View>
                  <Text style={s.revenueDate}>{new Date(r.revenue_date).toLocaleDateString('en-GB')}</Text>
                </View>
              ))
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f0f4f8' },
  scroll: { flex: 1, paddingHorizontal: 18, paddingTop: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, marginBottom: 18, gap: 12 },
  opsTitle: { fontSize: 28, fontWeight: '900', color: '#0d1b2a' },
  opsSubtitle: { fontSize: 13, color: '#6b7f90', marginTop: 4 },
  monthNavContainer: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  monthNavButton: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  monthNavArrow: { fontSize: 18, fontWeight: '700', color: '#1a7fc4' },
  monthDisplay: { fontSize: 13, fontWeight: '700', color: '#0d1b2a', minWidth: 100, textAlign: 'center' },
  subNavigation: { flexDirection: 'row', backgroundColor: '#eef4fb', borderRadius: 999, padding: 6, marginBottom: 16, marginHorizontal: 18 },
  subTab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 999 },
  subTabActive: { backgroundColor: '#fff' },
  subTabText: { fontSize: 13, fontWeight: '700', color: '#9aa8b4' },
  subTabTextActive: { color: '#1a7fc4' },
  addExpenseBtn: { backgroundColor: '#1a7fc4', marginLeft: 'auto', borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16 },
  addExpenseText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  totalExpensesCard: { backgroundColor: '#ffe5e5', borderRadius: 14, padding: 20, marginHorizontal: 18, marginBottom: 20, alignItems: 'center' },
  totalExpensesLabel: { fontSize: 12, color: '#8b5a5a', marginBottom: 8, fontWeight: '700' },
  totalExpensesValue: { fontSize: 28, fontWeight: '800', color: '#ef4444', marginBottom: 4 },
  totalExpensesPercent: { fontSize: 12, color: '#8b5a5a' },
  smallStat: { borderRadius: 10, padding: 12, minWidth: 120, alignItems: 'center', justifyContent: 'center' },
  smallStatLabel: { fontSize: 12, fontWeight: '700', color: '#1a7fc4', marginBottom: 6 },
  smallStatValue: { fontSize: 14, fontWeight: '800', color: '#0d1b2a' },
  byDateLabel: { fontSize: 16, fontWeight: '800', color: '#0d1b2a', marginHorizontal: 18, marginBottom: 12 },
  summaryMiniRow: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 18, marginBottom: 16, gap: 12 },
  summaryMiniRowCentered: { flexDirection: 'row', justifyContent: 'center', marginHorizontal: 18, marginBottom: 16 },
  summaryMiniCard: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 14, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 2 },
  summaryMiniLabel: { fontSize: 12, color: '#6b7f90', fontWeight: '700' },
  summaryMiniValue: { fontSize: 18, fontWeight: '800', color: '#0d1b2a', marginTop: 6 },
  summaryMiniSub: { fontSize: 12, color: '#17a97a', marginTop: 6 },
  tripCard: { backgroundColor: '#fff', borderRadius: 12, marginHorizontal: 18, marginBottom: 10, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 2 },
  tripCardHeader: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  tripDateBadge: { width: 50, height: 50, borderRadius: 10, backgroundColor: '#1a7fc4', alignItems: 'center', justifyContent: 'center' },
  tripDateDay: { fontSize: 14, fontWeight: '800', color: '#fff' },
  tripDateMonth: { fontSize: 10, color: 'rgba(255,255,255,0.8)' },
  tripName: { fontSize: 14, fontWeight: '700', color: '#0d1b2a' },
  tripExpensesCount: { fontSize: 12, color: '#6b7f90', marginTop: 2 },
  tripExpenseAmount: { fontSize: 14, fontWeight: '700', color: '#ef4444', marginLeft: 'auto' },
  expandIcon: { fontSize: 12, color: '#6b7f90', marginLeft: 8 },
  tripDetailsContainer: { backgroundColor: '#f0f5fa', paddingVertical: 12, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: '#eef5ff' },
  expenseItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 6, gap: 10 },
  expenseCategoryIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  expenseCategoryIconText: { fontSize: 18 },
  expenseCategoryLabel: { fontSize: 12, fontWeight: '600', color: '#0d1b2a' },
  expenseNote: { fontSize: 11, color: '#6b7f90', marginTop: 2 },
  expenseAmount: { fontSize: 12, fontWeight: '700', color: '#374858' },
  tripSummaryRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 6, borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.05)', gap: 8 },
  tripSummaryBlock: { flex: 1, alignItems: 'center' },
  tripSummaryLabel: { fontSize: 10, fontWeight: '700', color: '#6b7f90', marginBottom: 4 },
  tripSummaryValue: { fontSize: 13, fontWeight: '700', color: '#1a7fc4' },
  addCostButton: { backgroundColor: '#eef5ff', borderRadius: 8, paddingVertical: 8, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
  addCostButtonText: { fontSize: 11, fontWeight: '700', color: '#1a7fc4' },
  addRevenueButton: { backgroundColor: '#e6f9f0', borderRadius: 8, paddingVertical: 8, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', marginLeft: 6 },
  addRevenueButtonText: { fontSize: 11, fontWeight: '700', color: '#17a97a' },
  addRevenueMainBtn: { backgroundColor: '#17a97a', borderRadius: 14, height: 52, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center', marginRight: 10, shadowColor: '#17a97a', shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  addRevenueMainBtnText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  viewRevenuesBtn: { backgroundColor: '#fff', borderRadius: 14, height: 52, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#d7e7fe', shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 2 },
  viewRevenuesBtnText: { fontSize: 14, fontWeight: '700', color: '#1a7fc4' },
  revenueItem: { backgroundColor: '#f8fafc', borderRadius: 12, padding: 12, marginBottom: 12, flexDirection: 'row', alignItems: 'center' },
  revenueAmount: { fontSize: 16, fontWeight: '800', color: '#17a97a' },
  revenueTripName: { fontSize: 12, color: '#6b7f90' },
  revenueNotes: { fontSize: 12, color: '#0d1b2a', marginTop: 6 },
  revenueDate: { fontSize: 12, color: '#6b7f90', marginLeft: 12 },
  noDataText: { fontSize: 14, color: '#6b7f90', textAlign: 'center', marginHorizontal: 18, marginTop: 40 },
  loadingText: { fontSize: 14, color: '#6b7f90', textAlign: 'center', marginTop: 40 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)', justifyContent: 'flex-end' },
  addExpenseModal: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '85%', padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#0d1b2a' },
  modalClose: { fontSize: 20, color: '#6b7f90' },
  dateLabel: { fontSize: 12, fontWeight: '700', color: '#0d1b2a', marginBottom: 10, textTransform: 'uppercase' },
  dateInputRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 20 },
  dateInput: { backgroundColor: '#f8fafc', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, fontSize: 13, color: '#0d1b2a', fontWeight: '600', minWidth: 90 },
  tripNameInput: { flex: 1, backgroundColor: '#f8fafc', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, fontSize: 13, color: '#0d1b2a' },
  categoryLabel: { fontSize: 12, fontWeight: '700', color: '#0d1b2a', marginBottom: 10, textTransform: 'uppercase' },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
  categoryOption: { backgroundColor: '#f8fafc', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, alignItems: 'center', gap: 4 },
  categoryOptionActive: { backgroundColor: '#e7f3ff', borderWidth: 1, borderColor: '#1a7fc4' },
  categoryDot: { width: 8, height: 8, borderRadius: 4 },
  categoryOptionText: { fontSize: 11, fontWeight: '600', color: '#0d1b2a' },
  amountLabel: { fontSize: 12, fontWeight: '700', color: '#0d1b2a', marginBottom: 10 },
  amountInput: { backgroundColor: '#eef5ff', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 14, fontSize: 24, fontWeight: '800', color: '#0d1b2a', marginBottom: 16, textAlign: 'center' },
  quickAmountButtons: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  quickAmountBtn: { flex: 1, backgroundColor: '#eef5ff', borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  quickAmountText: { fontSize: 12, fontWeight: '700', color: '#1a7fc4' },
  noteLabel: { fontSize: 12, fontWeight: '700', color: '#0d1b2a', marginBottom: 10 },
  noteInput: { backgroundColor: '#f8fafc', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, fontSize: 13, color: '#0d1b2a', minHeight: 60, textAlignVertical: 'top', marginBottom: 16 },
  addCostToListBtn: { backgroundColor: '#eef5ff', borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginBottom: 20, borderWidth: 1, borderColor: '#d7e7fe' },
  addCostToListBtnText: { fontSize: 13, fontWeight: '700', color: '#1a7fc4' },
  costItemsLabel: { fontSize: 12, fontWeight: '700', color: '#0d1b2a', marginBottom: 10 },
  costItemsList: { backgroundColor: '#f8fafc', borderRadius: 12, padding: 10, marginBottom: 16 },
  costItemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 8 },
  costItemContent: { flex: 1 },
  costItemCategoryText: { fontSize: 12, fontWeight: '600', color: '#0d1b2a' },
  costItemNoteText: { fontSize: 11, color: '#6b7f90', marginTop: 2 },
  costItemAmountText: { fontSize: 12, fontWeight: '700', color: '#374858' },
  costItemRemoveBtnText: { fontSize: 16, color: '#ef4444', fontWeight: '700' },
  noCostItemsText: { fontSize: 12, color: '#6b7f90', textAlign: 'center', paddingVertical: 20 },
  saveAllExpensesBtn: { backgroundColor: '#1a7fc4', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 16 },
  saveAllExpensesBtnDisabled: { backgroundColor: '#d7e7fe', opacity: 0.6 },
  saveAllExpensesBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
