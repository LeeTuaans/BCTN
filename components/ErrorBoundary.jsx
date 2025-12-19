import React from 'react';
import { Button, ScrollView, StyleSheet, Text, View } from 'react-native';
import { theme } from '../constants/theme';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('🔴 ERROR BOUNDARY:', error);
    console.error('🔴 STACK:', errorInfo.componentStack);
    
    // Log to a service in production
    this.setState({
      error: error.toString(),
      errorInfo: errorInfo.componentStack
    });
  }

  resetError = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Text style={styles.title}> Ứng dụng gặp lỗi</Text>
          <Text style={styles.subtitle}>Đừng lo, bạn có thể thử lại</Text>
          <Button 
            title="Thử lại" 
            onPress={this.resetError}
            color={theme.colors.primary}
          />
          <ScrollView style={styles.scrollView}>
            <Text style={styles.errorText}>{this.state.error}</Text>
            <Text style={styles.stackText}>{this.state.errorInfo}</Text>
          </ScrollView>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: '#fff',
    justifyContent: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: theme.colors.rose,
    marginBottom: 10,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: theme.colors.text,
    marginBottom: 20,
    textAlign: 'center',
  },
  scrollView: {
    flex: 1,
    marginTop: 20,
  },
  errorText: {
    fontSize: 16,
    color: 'red',
    marginBottom: 10,
  },
  stackText: {
    fontSize: 12,
    color: '#666',
    fontFamily: 'monospace',
  },
});

export default ErrorBoundary;
