import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import Markdown from 'react-native-markdown-display';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { AuthService } from '../services/authService';
import { StorageService } from '../services/storageService';
import { COLORS } from '../constants/colors';

type RootStackParamList = {
  Login: undefined;
  Chat: undefined;
};

type ChatScreenNavigationProp = StackNavigationProp<RootStackParamList, 'Chat'>;

interface Message {
  id: string;
  text: string;
  sender: 'user' | 'ai';
  timestamp: Date;
}

const ChatScreen: React.FC = () => {
  const navigation = useNavigation<ChatScreenNavigationProp>();
  const insets = useSafeAreaInsets();
  const [userName, setUserName] = useState<string>('');
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      text: 'Hello! How can I help you today?',
      sender: 'ai',
      timestamp: new Date(),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    const loadUser = async () => {
      const user = await StorageService.getUser();
      setUserName(user?.name || user?.email || '');
    };
    loadUser();
  }, []);

  const sendChatMessage = async (message: string) => {
    try {
      const token = await StorageService.getToken();
      if (!token) {
        throw new Error('No authentication token found');
      }

      const user = await StorageService.getUser();

      if (!user || !user.tenantId) {
        throw new Error('User tenant ID not found');
      }

      const response = await fetch(
        `https://forge-staging-api.onrender.com/gateway/ai/chatBot?tenantId=${user.tenantId}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            section: 'test',
            message: message,
          }),
        },
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error('Chat API error:', error);
      throw error;
    }
  };

  const handleSend = async () => {
    if (!inputText.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      text: inputText.trim(),
      sender: 'user',
      timestamp: new Date(),
    };

    // Add user message
    setMessages(prev => [...prev, userMessage]);
    setInputText('');
    setIsLoading(true);

    // Add "AI is generating..." message with loader
    const generatingMessage: Message = {
      id: 'generating',
      text: 'AI is generating',
      sender: 'ai',
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, generatingMessage]);

    // Animate dots
    let dotCount = 0;
    const dotInterval = setInterval(() => {
      dotCount = (dotCount + 1) % 4;
      const dots = '.'.repeat(dotCount);
      setMessages(prev =>
        prev.map(msg =>
          msg.id === 'generating'
            ? { ...msg, text: `AI is generating${dots}` }
            : msg,
        ),
      );
    }, 500);

    // Store interval to clear later
    const clearDots = () => clearInterval(dotInterval);

    // Scroll to bottom
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);

    try {
      const response = await sendChatMessage(userMessage.text);
      console.log('Chat API Response:', response);

      // Clear dot animation
      clearDots();

      // Remove generating message and add actual AI response
      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        text:
          response.reply ||
          response.data?.message ||
          response.message ||
          "Sorry, I couldn't process that request.",
        sender: 'ai',
        timestamp: new Date(),
      };

      setMessages(prev => [
        ...prev.filter(msg => msg.id !== 'generating'),
        aiMessage,
      ]);
    } catch {
      // Clear dot animation
      clearDots();

      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        text: "Sorry, I'm having trouble connecting. Please try again.",
        sender: 'ai',
        timestamp: new Date(),
      };
      setMessages(prev => [
        ...prev.filter(msg => msg.id !== 'generating'),
        errorMessage,
      ]);
    } finally {
      setIsLoading(false);
      // Scroll to bottom after AI response
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  };

  const handleLogout = async () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          try {
            await AuthService.logout();
            navigation.reset({
              index: 0,
              routes: [{ name: 'Login' }],
            });
          } catch (error) {
            Alert.alert(
              'Failed to logout',
              error instanceof Error ? error.message : 'Unknown error occurred',
            );
          }
        },
      },
    ]);
  };

  const renderMessage = ({ item }: { item: Message }) => (
    <View
      style={[
        styles.messageContainer,
        item.sender === 'user'
          ? styles.userMessageContainer
          : styles.aiMessageContainer,
      ]}
    >
      <View
        style={[
          styles.messageBubble,
          item.sender === 'user'
            ? styles.userMessageBubble
            : styles.aiMessageBubble,
        ]}
      >
        <View style={styles.messageContent}>
          {item.sender === 'ai' && item.id !== 'generating' ? (
            <Markdown>{item.text}</Markdown>
          ) : (
            <Text
              style={[
                styles.messageText,
                item.sender === 'user'
                  ? styles.userMessageText
                  : styles.aiMessageText,
              ]}
            >
              {item.text}
            </Text>
          )}
          {item.id === 'generating' && (
            <ActivityIndicator
              size="small"
              color={item.sender === 'user' ? COLORS.white : COLORS.dark}
              style={styles.loader}
            />
          )}
        </View>
        <Text
          style={
            item.sender === 'user'
              ? { ...styles.timestamp, color: COLORS.white }
              : { ...styles.timestamp, color: COLORS.gray }
          }
        >
          {item.timestamp.toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.keyboardAvoidingView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.header}>
          <View style={styles.userInfo}>
            <Icon name="account-circle" size={24} color={COLORS.primary} />
            <Text style={styles.headerTitle}>{userName || 'ChatAI'}</Text>
          </View>
          <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
            <Icon name="logout" size={24} color={COLORS.danger} />
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>

        <FlatList
          ref={flatListRef}
          data={messages}
          renderItem={renderMessage}
          keyExtractor={item => item.id}
          style={styles.messagesList}
          contentContainerStyle={styles.messagesContainer}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() =>
            flatListRef.current?.scrollToEnd({ animated: true })
          }
        />

        <View
          style={[
            styles.inputContainer,
            { paddingBottom: Math.max(insets.bottom, 10) },
          ]}
        >
          <View style={styles.inputRow}>
            <TextInput
              style={styles.textInput}
              value={inputText}
              onChangeText={setInputText}
              placeholder="Type your message..."
              placeholderTextColor={COLORS.gray}
              multiline
              maxLength={500}
            />
            <TouchableOpacity
              style={[
                styles.sendButton,
                (!inputText.trim() || isLoading) && styles.sendButtonDisabled,
              ]}
              onPress={handleSend}
              disabled={!inputText.trim() || isLoading}
            >
              <Text style={styles.sendButtonText}>Send</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.light,
  },
  keyboardAvoidingView: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.dark,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    minHeight: 36,
  },
  logoutText: {
    color: COLORS.danger,
    fontWeight: '600',
    fontSize: 16,
  },
  messagesList: {
    flex: 1,
  },
  messagesContainer: {
    padding: 16,
  },
  messageContainer: {
    marginBottom: 16,
    maxWidth: '80%',
  },
  userMessageContainer: {
    alignSelf: 'flex-end',
  },
  aiMessageContainer: {
    alignSelf: 'flex-start',
  },
  messageBubble: {
    borderRadius: 16,
    padding: 12,
  },
  userMessageBubble: {
    backgroundColor: COLORS.primary,
  },
  aiMessageBubble: {
    backgroundColor: COLORS.lightGray,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 20,
  },
  userMessageText: {
    color: COLORS.white,
  },
  aiMessageText: {
    color: COLORS.dark,
  },
  messageContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loader: {
    marginLeft: 8,
  },

  timestamp: {
    fontSize: 12,
    color: COLORS.gray,
    marginTop: 4,
    textAlign: 'right',
  },
  inputContainer: {
    borderTopWidth: 1,
    borderTopColor: COLORS.lightGray,
    backgroundColor: COLORS.white,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 10,
  },
  textInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.lightGray,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginRight: 8,
    maxHeight: 100,
    fontSize: 16,
    backgroundColor: COLORS.white,
    textAlignVertical: 'top',
  },
  sendButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: COLORS.lightGray,
    opacity: 0.9,
  },
  sendButtonText: {
    color: COLORS.white,
    fontWeight: '800',
    fontSize: 16,
  },
});

export default ChatScreen;
