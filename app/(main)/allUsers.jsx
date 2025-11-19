import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import Header from '../../components/Header';
import Loading from '../../components/Loading';
import ScreenWrapper from '../../components/ScreenWrapper';
import UserCard from '../../components/UserCard';
import { theme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { hp, wp } from '../../helpers/common';
import { supabase } from '../../lib/supabase';

/**
 * ⚠️ TEMPORARY SCREEN - Để test Friend System
 * Show tất cả users trong hệ thống
 * XÓA SAU KHI CÓ SEARCH
 */

const AllUsers = () => {
  const { user } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAllUsers();
  }, []);

  const fetchAllUsers = async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, image, email, department, bio')
        .neq('id', user.id) // Loại bỏ chính mình
        .order('name', { ascending: true })
        .limit(50);

      if (error) {
        console.log('fetchAllUsers error:', error);
      } else {
        setUsers(data || []);
      }
    } catch (error) {
      console.log('fetchAllUsers error:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <ScreenWrapper bg="white">
        <View style={styles.container}>
          <Header title="All Users (Test)" showBackButton mb={10} />
          <View style={styles.center}>
            <Loading />
          </View>
        </View>
      </ScreenWrapper>
    );
  }

  return (
    <ScreenWrapper bg="white">
      <View style={styles.container}>
        <Header title="🧪 All Users (Test)" showBackButton mb={10} />
        
        <Text style={styles.warningText}>
          ⚠️ Màn hình test tạm thời - Sẽ xóa sau khi có Search
        </Text>
        
        <FlatList
          data={users}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <UserCard
              user={item}
              onPress={() => router.push(`/userProfile?userId=${item.id}`)}
            />
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      </View>
    </ScreenWrapper>
  );
};

export default AllUsers;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: wp(4),
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  warningText: {
    fontSize: hp(1.6),
    color: theme.colors.rose,
    textAlign: 'center',
    padding: hp(1.5),
    backgroundColor: '#fff3cd',
    borderRadius: theme.radius.md,
    marginBottom: hp(2),
    borderWidth: 1,
    borderColor: '#ffc107',
  },
  listContent: {
    paddingBottom: 20,
  },
});