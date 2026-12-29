import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  X, Users, UserPlus, Check, Search, Trash2, Loader2, User, MessageCircle,
  Clapperboard, Plus, MoreVertical, Send, LogOut, Lock, Mail,
  Image as ImageIcon, Upload
} from 'lucide-react';
import { socialAPI, clubAPI } from '../services/api';
import PublicProfileModal from '../components/PublicProfileModal';
import DirectChatModal from '../components/DirectChatModal';
import WatchPartyModal from '../components/WatchPartyModal';
import ClubDetailModal from '../components/ClubDetailModal';
import ClubEditModal from '../components/ClubEditModal';
import ClubInviteModal from '../components/ClubInviteModal';
import ClubPostCard from '../components/ClubPostCard';
import ImageViewer from '../components/ImageViewer';
import { useI18n } from '../i18n';
import { isDesktop } from '../hooks/useAutoFocusDesktop';

const EMPTY_FRIENDS = { friends: [], incoming: [], outgoing: [], friendsCount: 0 };

const Avatar = ({ url, alt, size = 44 }) => (
  <span className="wa-avatar" style={{ width: size, height: size }}>
    {url ? (
      <img src={url} alt={alt} onError={(event) => { event.currentTarget.style.display = 'none'; }} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
    ) : (
      <User size={Math.round(size * 0.55)} />
    )}
  </span>
);

const ClubAvatar = ({ name, url, size = 44 }) => (
  <span className="wa-avatar wa-club-avatar" style={{ width: size, height: size }}>
    {url ? (
      <img src={url} alt={name} onError={(event) => { event.currentTarget.style.display = 'none'; }} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
    ) : (
      <span className="wa-club-initials">{name ? name.charAt(0).toUpperCase() : '?'}</span>
    )}
  </span>
);

const readImageAsDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error('read-image'));
  reader.readAsDataURL(file);
});

const FriendsPage = ({ user, onBack, onOpenClubs, initialTab = 'amigos', initialClubId = null, initialChatFriendId = null }) => {
  const { t, formatDateTime } = useI18n();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [friendsData, setFriendsData] = useState(EMPTY_FRIENDS);
  const [clubs, setClubs] = useState([]);
  const [clubsHasMore, setClubsHasMore] = useState(false);
  const [clubsLoadingMore, setClubsLoadingMore] = useState(false);
  const [clubsOffset, setClubsOffset] = useState(0);
  const [userQuery, setUserQuery] = useState('');
  const [userResults, setUserResults] = useState([]);
  const [clubQuery, setClubQuery] = useState('');
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [searchingClubs, setSearchingClubs] = useState(false);
  const [busyKey, setBusyKey] = useState('');
  const [profileUsername, setProfileUsername] = useState('');
  const [threads, setThreads] = useState([]);
  const [parties, setParties] = useState([]);
  const [chatFriend, setChatFriend] = useState(null);
  const [inviteFriend, setInviteFriend] = useState(null);
  const [openPartyId, setOpenPartyId] = useState(null);
  const [activeTab, setActiveTab] = useState(initialTab);
  const [creatingClub, setCreatingClub] = useState(false);
  const [newClubName, setNewClubName] = useState('');
  const [newClubDesc, setNewClubDesc] = useState('');
  const [newClubPrivate, setNewClubPrivate] = useState(false);
  const [newClubAvatar, setNewClubAvatar] = useState(null);
  const [newClubAvatarUrl, setNewClubAvatarUrl] = useState('');
  const [newClubCover, setNewClubCover] = useState(null);
  const [newClubCoverUrl, setNewClubCoverUrl] = useState('');
  const [clubDetail, setClubDetail] = useState(null);
  const [editingClub, setEditingClub] = useState(null);
  const [invitingClub, setInvitingClub] = useState(null);
  const [clubInvites, setClubInvites] = useState([]);
  const [clubChatId, setClubChatId] = useState(null);
  const [clubChatMessages, setClubChatMessages] = useState([]);
  const [clubChatContent, setClubChatContent] = useState('');
  const [clubChatLoading, setClubChatLoading] = useState(false);
  const clubChatInputRef = useRef(null);
  const [clubPosts, setClubPosts] = useState([]);
  const [clubPostsLoading, setClubPostsLoading] = useState(false);
  const [clubForPosts, setClubForPosts] = useState(null);
  const [postContent, setPostContent] = useState('');
  const [postImage, setPostImage] = useState('');
  const [posting, setPosting] = useState(false);
  const [imagePostId, setImagePostId] = useState(null);
  const [pendingReactionIds, setPendingReactionIds] = useState({});
  const pendingReactionIdsRef = useRef(new Set());
  const [clubForChat, setClubForChat] = useState(null);
  const [menuOpenFriendId, setMenuOpenFriendId] = useState(null);
  const [menuStyle, setMenuStyle] = useState(null);
  const menuButtonRef = useRef(null);
  const menuDropdownRef = useRef(null);
  const flashTimerRef = useRef(null);
  const initialClubHandledRef = useRef(false);
  const initialChatHandledRef = useRef(false);

  useEffect(() => () => window.clearTimeout(flashTimerRef.current), []);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuOpenFriendId && !event.target.closest('.wa-friend-actions')) {
        setMenuOpenFriendId(null);
        setMenuStyle(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpenFriendId]);

  useLayoutEffect(() => {
    const trigger = menuButtonRef.current;
    const dropdown = menuDropdownRef.current;
    if (!menuOpenFriendId || !trigger || !dropdown) {
      setMenuStyle(null);
      return undefined;
    }

    const updatePosition = () => {
      const triggerRect = trigger.getBoundingClientRect();
      const menuWidth = dropdown.offsetWidth || 160;
      const menuHeight = dropdown.offsetHeight || 0;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const margin = 8;
      const gap = 6;
      const maxHeight = Math.max(0, viewportHeight - margin * 2);
      const spaceBelow = viewportHeight - triggerRect.bottom - gap - margin;
      const spaceAbove = triggerRect.top - gap - margin;
      const openUp = spaceBelow < menuHeight && spaceAbove > spaceBelow;
      let top = openUp ? triggerRect.top - gap - menuHeight : triggerRect.bottom + gap;
      top = Math.max(margin, Math.min(top, viewportHeight - margin - menuHeight));
      let left = triggerRect.right - menuWidth;
      left = Math.max(margin, Math.min(left, viewportWidth - margin - menuWidth));

      const nextStyle = {
        position: 'fixed',
        top: `${Math.round(top)}px`,
        left: `${Math.round(left)}px`,
        right: 'auto',
        bottom: 'auto',
        marginTop: '0px'
      };
      if (menuHeight > maxHeight) {
        nextStyle.maxHeight = `${maxHeight}px`;
        nextStyle.overflowY = 'auto';
      }

      setMenuStyle((previous) => {
        if (
          previous
          && previous.position === nextStyle.position
          && previous.top === nextStyle.top
          && previous.left === nextStyle.left
          && previous.maxHeight === nextStyle.maxHeight
          && previous.overflowY === nextStyle.overflowY
        ) {
          return previous;
        }
        return nextStyle;
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [menuOpenFriendId]);

  const flash = (text) => {
    setMessage(text);
    window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setMessage(''), 3000);
  };

  const refreshFriends = async () => {
    const data = await socialAPI.getFriends();
    setFriendsData(data);
  };

  const refreshThreads = async () => {
    const data = await socialAPI.getDirectThreads().catch(() => ({ threads: [] }));
    setThreads(data.threads || []);
  };

  const openChat = (friend) => {
    // Al abrir el chat, el backend marcará los mensajes como leídos; limpiamos
    // el contador localmente para que el badge desaparezca de inmediato.
    setThreads((previous) => previous.map((thread) => (
      Number(thread.friend_id) === Number(friend.user_id)
        ? { ...thread, unread: 0 }
        : thread
    )));
    setChatFriend(friend);
  };

  const loadClubs = async (append = false) => {
    try {
      const data = await clubAPI.getAll(clubQuery, { limit: 20, offset: append ? clubsOffset : 0 });
      if (append) {
        setClubs((previous) => [...previous, ...data.clubs]);
        setClubsOffset(data.nextOffset);
      } else {
        setClubs(data.clubs);
        setClubsOffset(data.nextOffset);
      }
      setClubsHasMore(data.hasMore);
    } catch (err) {
      if (!append) setError(err.message || t('friends.loadClubsError'));
    }
  };

  const openClubChat = async (club) => {
    setClubForChat(club);
    setClubChatId(club.id);
    setClubChatMessages([]);
    setClubChatContent('');
    setClubChatLoading(true);
    try {
      const data = await clubAPI.getMessages(club.id);
      setClubChatMessages(data.messages || []);
    } catch (err) {
      setError(err.message || t('friends.loadChatError'));
    } finally {
      setClubChatLoading(false);
    }
  };

  const openClubPosts = async (club) => {
    setClubForPosts(club);
    setClubPosts([]);
    setImagePostId(null);
    setClubPostsLoading(true);
    try {
      const data = await clubAPI.getPosts(club.id);
      setClubPosts(data.posts || []);
    } catch (err) {
      setError(err.message || t('friends.loadPostsError'));
    } finally {
      setClubPostsLoading(false);
    }
  };

  const openClubDetail = async (club) => {
    setClubDetail(club);
    if (club.joined) {
      try {
        const detail = await clubAPI.get(club.id);
        setClubDetail((current) => (current && current.id === detail.id ? detail : current));
      } catch {
        // Sin permisos/detalle: nos quedamos con la info básica de la lista.
      }
    }
  };

  const handlePostImage = async (file) => {
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file);
      setPostImage(dataUrl);
    } catch (err) {
      setError(t('friends.readImageError'));
    }
  };

  const submitClubPost = async (event) => {
    event.preventDefault();
    if (!clubForPosts) return;
    const content = postContent.trim();
    if ((!content && !postImage) || posting) return;
    setPosting(true);
    setError('');
    try {
      await clubAPI.createPost(clubForPosts.id, content, postImage || undefined);
      setPostContent('');
      setPostImage('');
      await openClubPosts(clubForPosts);
    } catch (err) {
      setError(err.message || t('friends.createPostError'));
    } finally {
      setPosting(false);
    }
  };

  const reactToPost = async (post, reaction) => {
    if (!post || pendingReactionIdsRef.current.has(post.id)) return;
    pendingReactionIdsRef.current.add(post.id);
    setPendingReactionIds((current) => ({ ...current, [post.id]: true }));
    setError('');
    try {
      const data = reaction
        ? await clubAPI.setPostReaction(post.club_id, post.id, reaction)
        : await clubAPI.removePostReaction(post.club_id, post.id);
      setClubPosts((current) => current.map((item) => (
        item.id === post.id
          ? { ...item, reactions: data.reactions || {}, my_reaction: data.my_reaction || null }
          : item
      )));
    } catch (err) {
      setError(err.message || t('friends.reactionError'));
    } finally {
      pendingReactionIdsRef.current.delete(post.id);
      setPendingReactionIds((current) => {
        const next = { ...current };
        delete next[post.id];
        return next;
      });
    }
  };

  useEffect(() => {
    if (clubForChat && isDesktop() && clubChatInputRef.current) {
      clubChatInputRef.current.focus();
    }
  }, [clubForChat]);

  const sendClubMessage = async (event) => {
    event.preventDefault();
    if (!clubChatContent.trim()) return;
    setClubChatLoading(true);
    try {
      await clubAPI.createMessage(clubChatId, clubChatContent.trim());
      setClubChatContent('');
      const data = await clubAPI.getMessages(clubChatId);
      setClubChatMessages(data.messages || []);
    } catch (err) {
      setError(err.message || t('friends.sendMessageError'));
    } finally {
      setClubChatLoading(false);
    }
  };

  useEffect(() => {
    setError('');
    setMessage('');
    setUserResults([]);
    setUserQuery('');
    setClubs([]);
    setClubsOffset(0);
    setClubQuery('');
    setClubInvites([]);

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const [friends, threadsData, partiesData] = await Promise.all([
          socialAPI.getFriends(),
          socialAPI.getDirectThreads().catch(() => ({ threads: [] })),
          socialAPI.getWatchParties().catch(() => ({ parties: [] }))
        ]);
        if (cancelled) return;
        setFriendsData(friends);
        setThreads(threadsData.threads || []);
        setParties(partiesData.parties || []);
        if (activeTab === 'clubes') {
          const inviteData = await clubAPI.getMyInvitations().catch(() => ({ invitations: [] }));
          if (!cancelled) setClubInvites(inviteData?.invitations || []);
          await loadClubs();
        }
      } catch (err) {
        if (!cancelled) setError(err.message || t('friends.loadCommunityError'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
    // loadClubs depende de clubQuery/clubsOffset que este efecto resetea; se
    // recarga por pestaña. Evitamos re-disparos al cambiar esos valores.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Deep-link: si se abrió la página apuntando a un club puntual, abrimos su
  // detalle una vez que la lista esté cargada.
  useEffect(() => {
    if (initialClubHandledRef.current || !initialClubId) return;
    const found = clubs.find((club) => club.id === initialClubId);
    if (!found) return;
    initialClubHandledRef.current = true;
    if (found.joined) {
      openClubPosts(found);
    } else {
      setClubDetail(found);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubs, initialClubId]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      // Escape cierra el panel abierto antes de navegar fuera de la página.
      if (clubForPosts) { setClubForPosts(null); return; }
      if (clubForChat) { setClubForChat(null); return; }
      onBack();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onBack, clubForPosts, clubForChat]);

  const handleSearchUsers = async (event) => {
    event.preventDefault();
    setError('');
    const query = userQuery.trim();
    if (query.length < 2) {
      setError(t('friends.searchMinUsers'));
      return;
    }
    setSearchingUsers(true);
    try {
      const data = await socialAPI.searchUsers(query);
      setUserResults(data.users || []);
    } catch (err) {
      setError(err.message || t('friends.searchUsersError'));
    } finally {
      setSearchingUsers(false);
    }
  };

  const handleSearchClubs = async (event) => {
    event.preventDefault();
    setError('');
    const query = clubQuery.trim();
    if (query.length < 2) {
      setError(t('friends.searchMinClubs'));
      return;
    }
    setSearchingClubs(true);
    try {
      const data = await clubAPI.getAll(query, { limit: 20, offset: 0 });
      setClubs(data.clubs);
      setClubsOffset(data.nextOffset);
      setClubsHasMore(data.hasMore);
    } catch (err) {
      setError(err.message || t('friends.searchClubsError'));
    } finally {
      setSearchingClubs(false);
    }
  };

  const handleAddFriend = async (target) => {
    setError('');
    setBusyKey(`user-${target.id}`);
    try {
      const result = await socialAPI.sendFriendRequest(target.username);
      flash(result.message || t('friends.requestSent'));
      setUserResults((previous) => previous.map((item) => (
        item.id === target.id
          ? { ...item, friendship: result.status === 'accepted' ? 'friends' : 'outgoing' }
          : item
      )));
      await refreshFriends();
    } catch (err) {
      setError(err.message || t('friends.sendRequestError'));
    } finally {
      setBusyKey('');
    }
  };

  const handleRespond = async (request, accept) => {
    setError('');
    setBusyKey(`req-${request.request_id}`);
    try {
      await socialAPI.respondFriendRequest(request.request_id, accept);
      flash(accept ? t('friends.nowFriends', { name: request.username }) : t('friends.requestRejected'));
      await refreshFriends();
    } catch (err) {
      setError(err.message || t('friends.respondError'));
    } finally {
      setBusyKey('');
    }
  };

  const handleRemoveFriend = async (friend) => {
    if (!window.confirm(t('friends.removeConfirm', { name: friend.username }))) return;
    setError('');
    setBusyKey(`friend-${friend.user_id}`);
    try {
      await socialAPI.removeFriend(friend.user_id);
      flash(t('friends.friendRemoved'));
      await refreshFriends();
    } catch (err) {
      setError(err.message || t('friends.removeError'));
    } finally {
      setBusyKey('');
    }
  };

  const handleJoinClub = async (club) => {
    setBusyKey(`club-${club.id}`);
    try {
      await clubAPI.join(club.id);
      flash(t('friends.joinedClub', { name: club.name }));
      setClubs((previous) => previous.map((c) => c.id === club.id ? { ...c, joined: true } : c));
    } catch (err) {
      setError(err.message || t('friends.joinClubError'));
    } finally {
      setBusyKey('');
    }
  };

  const handleLeaveClub = async (club) => {
    if (!window.confirm(t('friends.leaveClubConfirm', { name: club.name }))) return;
    setBusyKey(`club-${club.id}`);
    try {
      await clubAPI.leave(club.id);
      flash(t('friends.leftClub', { name: club.name }));
      setClubs((previous) => previous.map((c) => c.id === club.id ? { ...c, joined: false } : c));
    } catch (err) {
      setError(err.message || t('friends.leaveClubError'));
    } finally {
      setBusyKey('');
    }
  };

  const handleJoinFromDetail = async (club) => {
    await handleJoinClub(club);
    setClubDetail(null);
    openClubPosts({ ...club, joined: true });
  };

  const handleLeaveFromDetail = async (club) => {
    await handleLeaveClub(club);
    setClubDetail(null);
  };

  const handleEditSaved = (updated) => {
    setClubs((previous) => previous.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)));
    setClubDetail((current) => (current && current.id === updated.id ? { ...current, ...updated } : current));
    setEditingClub(null);
    flash(t('friends.clubUpdated'));
  };

  const handleCreateImage = async (kind, file) => {
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file);
      if (kind === 'cover') {
        setNewClubCover(dataUrl);
        setNewClubCoverUrl('');
      } else {
        setNewClubAvatar(dataUrl);
        setNewClubAvatarUrl('');
      }
    } catch (err) {
      setError(t('friends.readImageError'));
    }
  };

  const handleCreateClub = async (event) => {
    event.preventDefault();
    setError('');
    const name = newClubName.trim();
    const desc = newClubDesc.trim();
    if (name.length < 3) {
      setError(t('friends.nameMin'));
      return;
    }
    setBusyKey('create-club');
    try {
      const data = await clubAPI.create({
        name,
        description: desc,
        is_private: newClubPrivate,
        avatar_url: newClubAvatar || newClubAvatarUrl.trim() || undefined,
        cover_url: newClubCover || newClubCoverUrl.trim() || undefined
      });
      flash(t('friends.clubCreated'));
      setCreatingClub(false);
      setNewClubName('');
      setNewClubDesc('');
      setNewClubPrivate(false);
      setNewClubAvatar(null);
      setNewClubAvatarUrl('');
      setNewClubCover(null);
      setNewClubCoverUrl('');
      setClubs((previous) => [{ ...data, joined: true }, ...previous]);
    } catch (err) {
      setError(err.message || t('friends.createClubError'));
    } finally {
      setBusyKey('');
    }
  };

  const handleRespondClubInvitation = async (invitation, accept) => {
    setError('');
    setBusyKey(`invite-${invitation.id}`);
    try {
      const result = await clubAPI.respondInvitation(invitation.id, accept);
      setClubInvites((previous) => previous.filter((item) => item.id !== invitation.id));
      if (accept && result?.club) {
        setClubs((previous) => {
          const exists = previous.some((item) => item.id === result.club.id);
          if (exists) {
            return previous.map((item) => (
              item.id === result.club.id ? { ...item, joined: true, member_count: result.club.member_count } : item
            ));
          }
          return [{ ...result.club, joined: true }, ...previous];
        });
      }
      flash(accept ? t('friends.inviteAccepted', { name: invitation.club_name }) : t('friends.inviteRejected', { name: invitation.club_name }));
    } catch (err) {
      setError(err.message || t('friends.respondInviteError'));
    } finally {
      setBusyKey('');
    }
  };

  const unreadByFriend = React.useMemo(() => {
    const map = {};
    (threads || []).forEach((t) => { map[t.friend_id] = t.unread || 0; });
    return map;
  }, [threads]);

  const lastMsgByFriend = React.useMemo(() => {
    const map = {};
    (threads || []).forEach((t) => { map[t.friend_id] = t; });
    return map;
  }, [threads]);

  const friendsWithUnread = React.useMemo(() => {
    return (friendsData.friends || []).map((friend) => ({
      ...friend,
      unread: unreadByFriend[friend.user_id] || 0,
      lastMsg: lastMsgByFriend[friend.user_id] || null
    })).sort((a, b) => {
      const aUnread = a.unread || 0;
      const bUnread = b.unread || 0;
      if (bUnread !== aUnread) return bUnread - aUnread;
      const aTime = a.lastMsg ? new Date(a.lastMsg.updated_at || a.lastMsg.created_at || 0).getTime() : 0;
      const bTime = b.lastMsg ? new Date(b.lastMsg.updated_at || b.lastMsg.created_at || 0).getTime() : 0;
      return bTime - aTime;
    });
  }, [friendsData.friends, unreadByFriend, lastMsgByFriend]);

  // Deep-link: al tocar una notificación de mensaje privado, abrimos la
  // conversación con ese remitente una vez que la lista de amigos cargó.
  useEffect(() => {
    if (initialChatHandledRef.current || !initialChatFriendId) return;
    const friend = friendsWithUnread.find(
      (item) => Number(item.user_id) === Number(initialChatFriendId)
    );
    if (!friend) return;
    initialChatHandledRef.current = true;
    openChat(friend);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [friendsWithUnread, initialChatFriendId]);

  const formatClubTime = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return formatDateTime(d);
  };

  const myClubs = clubs.filter((club) => club.joined);
  const publicClubs = clubs.filter((club) => !club.joined && !club.is_private);

  const renderClubItem = (club) => (
    <li
      key={club.id}
      className={`social-item wa-club-item ${club.joined ? 'wa-club-joined' : ''}`}
      onClick={() => (club.joined ? openClubPosts(club) : openClubDetail(club))}
    >
      <div className="wa-club-left">
        <ClubAvatar name={club.name} url={club.avatar_url} size={44} />
        <div className="wa-club-info" style={{ marginLeft: '0.5rem' }}>
          <div className="wa-club-name">
            {club.is_private && <Lock size={12} className="wa-club-lock" />}
            {club.name}
          </div>
          <div className="wa-club-preview">
            {club.is_private ? t('friends.privatePreview') : ''}
            {club.description ? club.description : t('friends.memberCount', { count: club.member_count || 0 })}
          </div>
        </div>
      </div>
      <div className="wa-club-actions">
        {club.joined ? (
          <>
            <button
              type="button"
              className="wa-action-btn wa-club-chat-btn"
              title={t('friends.chatBtn')}
              aria-label={t('friends.openGroupChat')}
              onClick={(e) => { e.stopPropagation(); openClubChat(club); }}
            >
              <MessageCircle size={16} />
            </button>
            <button
              type="button"
              className="btn-details-secondary wa-club-leave-btn"
              title={t('friends.leaveClub', { name: club.name })}
              aria-label={t('friends.leaveClub', { name: club.name })}
              onClick={(e) => { e.stopPropagation(); handleLeaveClub(club); }}
              disabled={busyKey === `club-${club.id}`}
            >
              <LogOut size={16} className="wa-club-leave-icon" aria-hidden="true" />
              <span className="wa-club-leave-label">{t('club.leave')}</span>
            </button>
          </>
        ) : club.is_private ? (
          <span className="wa-club-locked-badge" title={t('friends.privateTitle')}>
            <Lock size={14} /> {t('club.private')}
          </span>
        ) : (
          <button
            type="button"
            className="btn-details-primary wa-club-join-btn"
            onClick={(e) => { e.stopPropagation(); handleJoinClub(club); }}
            disabled={busyKey === `club-${club.id}`}
          >
            {t('club.join')}
          </button>
        )}
      </div>
    </li>
  );

  const imagePost = imagePostId === null
    ? null
    : clubPosts.find((post) => post.id === imagePostId) || null;

  return (
    <div className="friends-page">
      <div className="friends-head">
        <div className="wa-tabs">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'amigos' ? 'nav-tab-active' : ''}`}
            aria-pressed={activeTab === 'amigos'}
            onClick={() => setActiveTab('amigos')}
          >
            {t('friends.tabsFriends')}
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'clubes' ? 'nav-tab-active' : ''}`}
            aria-pressed={activeTab === 'clubes'}
            onClick={() => setActiveTab('clubes')}
          >
            {t('friends.tabsClubs')}
          </button>
        </div>
      </div>

      {creatingClub && (
        <div className="wa-create-club-card">
          <h3>{t('friends.createClub')}</h3>
          <form onSubmit={handleCreateClub} className="wa-create-club-form">
            <input
              type="text"
              value={newClubName}
              onChange={(event) => setNewClubName(event.target.value)}
              placeholder={t('friends.clubName')}
              aria-label={t('friends.clubName')}
              className="wa-create-input"
              maxLength={80}
            />
            <textarea
              value={newClubDesc}
              onChange={(event) => setNewClubDesc(event.target.value)}
              placeholder={t('friends.clubDesc')}
              aria-label={t('friends.clubDescAria')}
              className="wa-create-textarea"
              maxLength={300}
            />

            <div className="wa-create-images">
              <div className="wa-create-image-field">
                <span className="wa-create-image-preview">
                  {(newClubCover || newClubCoverUrl.trim()) ? (
                    <img src={newClubCover || newClubCoverUrl.trim()} alt={t('friends.cover')} onError={(event) => { event.currentTarget.style.display = 'none'; }} />
                  ) : (
                    <span><ImageIcon size={18} /> {t('friends.noCover')}</span>
                  )}
                </span>
                <div className="wa-create-image-buttons">
                  <label className="btn-details-secondary wa-file-btn">
                    <Upload size={13} /> {t('friends.cover')}
                    <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => handleCreateImage('cover', event.target.files?.[0])} />
                  </label>
                </div>
                <input
                  type="text"
                  value={newClubCoverUrl}
                  onChange={(event) => { setNewClubCoverUrl(event.target.value); setNewClubCover(null); }}
                  placeholder={t('friends.coverUrlPlaceholder')}
                  className="wa-create-input"
                  aria-label={t('friends.coverUrlAria')}
                />
              </div>

              <div className="wa-create-image-field">
                <span className="wa-create-image-preview wa-create-image-preview-avatar">
                  {(newClubAvatar || newClubAvatarUrl.trim()) ? (
                    <img src={newClubAvatar || newClubAvatarUrl.trim()} alt={t('friends.photo')} onError={(event) => { event.currentTarget.style.display = 'none'; }} />
                  ) : (
                    <span>{newClubName.trim().charAt(0).toUpperCase() || '?'}</span>
                  )}
                </span>
                <div className="wa-create-image-buttons">
                  <label className="btn-details-secondary wa-file-btn">
                    <Upload size={13} /> {t('friends.photo')}
                    <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => handleCreateImage('avatar', event.target.files?.[0])} />
                  </label>
                </div>
                <input
                  type="text"
                  value={newClubAvatarUrl}
                  onChange={(event) => { setNewClubAvatarUrl(event.target.value); setNewClubAvatar(null); }}
                  placeholder={t('friends.photoUrlPlaceholder')}
                  className="wa-create-input"
                  aria-label={t('friends.photoUrlAria')}
                />
              </div>
            </div>

            <label className="wa-create-private">
              <input
                type="checkbox"
                checked={newClubPrivate}
                onChange={(event) => setNewClubPrivate(event.target.checked)}
              />
              <span><Lock size={12} /> {t('friends.private')}</span>
            </label>
            <div className="wa-create-actions">
              <button type="button" className="wa-create-cancel" onClick={() => setCreatingClub(false)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="wa-create-save" disabled={busyKey === 'create-club'}>
                {busyKey === 'create-club' ? t('friends.creating') : t('friends.createClub')}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="friends-body">
        {error && <div className="anime-details-error" role="alert">{error}</div>}
        {message && <div className="anime-details-message" role="status">{message}</div>}

        {loading ? (
          <div className="anime-details-loading">
            <Loader2 size={20} className="spin" /> {t('common.loading')}
          </div>
        ) : (
          <>
            <section className="wa-section wa-search-section">
              <form className="social-inline-form" onSubmit={activeTab === 'amigos' ? handleSearchUsers : handleSearchClubs}>
                <input
                  type="text"
                  value={activeTab === 'amigos' ? userQuery : clubQuery}
                  onChange={(event) => {
                    if (activeTab === 'amigos') setUserQuery(event.target.value);
                    else setClubQuery(event.target.value);
                  }}
                  placeholder={activeTab === 'amigos' ? t('friends.searchUsersPlaceholder') : t('friends.searchClubsPlaceholder')}
                  className="anime-details-input"
                  aria-label={t('friends.searchAria')}
                />
                <button type="submit" className="btn-details-primary wa-search-btn" disabled={activeTab === 'amigos' ? searchingUsers : searchingClubs}>
                  <Search size={14} />
                </button>
                {activeTab === 'clubes' && (
                  <button type="button" className="wa-new-club-btn" aria-label={t('friends.createClubAria')} onClick={() => setCreatingClub(!creatingClub)}>
                    <Plus size={14} />
                  </button>
                )}
              </form>
              {activeTab === 'amigos' && userResults.length > 0 && (
                <ul className="social-list wa-search-results">
                  {userResults.map((result) => (
                    <li key={result.id} className="social-item wa-user-item">
                      <div className="social-user">
                        <Avatar url={result.avatar_url} alt={result.username} />
                        <span>{result.username}</span>
                      </div>
                      <div className="social-actions">
                        {result.friendship === 'none' && (
                          <button
                            type="button"
                            className="btn-details-primary"
                            onClick={() => handleAddFriend(result)}
                            disabled={busyKey === `user-${result.id}`}
                          >
                            <UserPlus size={14} /> {t('friends.add')}
                          </button>
                        )}
                        {result.friendship === 'outgoing' && <span className="social-note">{t('friends.sent')}</span>}
                        {result.friendship === 'incoming' && <span className="social-note">{t('friends.request')}</span>}
                        {result.friendship === 'friends' && <span className="social-note">{t('friends.friends')}</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {activeTab === 'amigos' ? (
              <>
                {friendsData.incoming.length > 0 && (
                  <section className="wa-section">
                    <h4><UserPlus size={16} /> {t('friends.incomingRequests')}</h4>
                    <ul className="social-list wa-requests-list">
                      {friendsData.incoming.map((request) => (
                        <li key={request.request_id} className="social-item wa-request-item">
                          <div className="social-user">
                            <Avatar url={request.avatar_url} alt={request.username} />
                            <span>{request.username}</span>
                          </div>
                          <div className="social-actions">
                            <button
                              type="button"
                              className="btn-details-primary"
                              onClick={() => handleRespond(request, true)}
                              disabled={busyKey === `req-${request.request_id}`}
                            >
                              <Check size={14} /> {t('friends.accept')}
                            </button>
                            <button
                              type="button"
                              className="btn-details-danger"
                              onClick={() => handleRespond(request, false)}
                              disabled={busyKey === `req-${request.request_id}`}
                            >
                              <X size={14} /> {t('friends.reject')}
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <section className="wa-section">
                  <h4><Users size={16} /> {t('friends.yourFriends', { count: friendsData.friendsCount })}</h4>
                  {friendsWithUnread.length === 0 ? (
                    <p className="anime-details-empty">{t('friends.noFriends')}</p>
                  ) : (
                    <ul className="social-list wa-friends-list">
                      {friendsWithUnread.map((friend) => {
                        const unread = friend.unread || 0;
                        return (
                          <li
                            key={friend.friendship_id}
                            className={`social-item wa-friend-item ${unread > 0 ? 'wa-friend-unread' : ''}`}
                            onClick={() => openChat(friend)}
                          >
                            <div className="wa-friend-left">
                              <Avatar url={friend.avatar_url} alt={friend.username} size={44} />
                              <div className="wa-friend-info" style={{ marginLeft: '0.5rem' }}>
                                <div className="wa-friend-name">{friend.username}</div>
                              </div>
                            </div>
                        <div className="wa-friend-actions">
                          {unread > 0 && (
                            <span className="wa-unread-badge">{unread > 9 ? '9+' : unread}</span>
                          )}
                          <div className="wa-menu">
                            <button
                              type="button"
                              className="wa-action-btn"
                              title={t('friends.menu')}
                              aria-label={t('friends.friendOptions')}
                              ref={menuOpenFriendId === friend.friendship_id ? menuButtonRef : undefined}
                              onClick={(e) => {
                                e.stopPropagation();
                                setMenuStyle(null);
                                setMenuOpenFriendId(menuOpenFriendId === friend.friendship_id ? null : friend.friendship_id);
                              }}
                            >
                              <MoreVertical size={18} />
                            </button>
                            {menuOpenFriendId === friend.friendship_id && (
                              <div
                                ref={menuDropdownRef}
                                className="wa-menu-dropdown"
                                style={menuStyle || undefined}
                              >
                                <button type="button" className="wa-menu-item" onClick={(e) => {
                                  e.stopPropagation();
                                  setMenuOpenFriendId(null);
                                  setMenuStyle(null);
                                  setProfileUsername(friend.username);
                                }}>
                                  <User size={14} /> {t('profile.viewProfile')}
                                </button>
                                <button type="button" className="wa-menu-item" onClick={(e) => {
                                  e.stopPropagation();
                                  setMenuOpenFriendId(null);
                                  setMenuStyle(null);
                                  setInviteFriend(friend);
                                }}>
                                  <Clapperboard size={14} /> {t('friends.watchTogether')}
                                </button>
                                <button type="button" className="wa-menu-item wa-menu-item-danger" onClick={(e) => {
                                  e.stopPropagation();
                                  setMenuOpenFriendId(null);
                                  setMenuStyle(null);
                                  handleRemoveFriend(friend);
                                }}>
                                  <Trash2 size={14} /> {t('friends.removeFriend')}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                {parties.length > 0 && (
                  <section className="wa-section">
                    <h4><Clapperboard size={16} /> {t('friends.activeSessions')}</h4>
                    <ul className="social-list">
                      {parties.map((party) => (
                        <li key={party.id} className="social-item">
                          <div className="social-user">
                            <span className="social-avatar"><Clapperboard size={16} /></span>
                            <span>{party.anime?.nombre} · Ep. {party.episode}</span>
                          </div>
                          <div className="social-actions">
                            <button type="button" className="btn-details-primary" onClick={() => setOpenPartyId(party.id)}>
                              {t('friends.enter')}
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            ) : (
              <section className="wa-section">
                {clubInvites.length > 0 && (
                  <div className="wa-club-invites">
                    <h4><Mail size={16} /> {t('friends.invitations', { count: clubInvites.length })}</h4>
                    <ul className="social-list">
                      {clubInvites.map((invitation) => (
                        <li key={invitation.id} className="social-item wa-club-item">
                          <div className="wa-club-left">
                            <ClubAvatar name={invitation.club_name} url={invitation.avatar_url} size={44} />
                            <div className="wa-club-info" style={{ marginLeft: '0.5rem' }}>
                              <div className="wa-club-name">
                                {invitation.is_private && <Lock size={12} className="wa-club-lock" />}
                                {invitation.club_name}
                              </div>
                              <div className="wa-club-preview">{t('friends.invitedYou', { name: invitation.inviter_username })}</div>
                            </div>
                          </div>
                          <div className="wa-club-actions">
                            <button
                              type="button"
                              className="btn-details-primary"
                              onClick={() => handleRespondClubInvitation(invitation, true)}
                              disabled={busyKey === `invite-${invitation.id}`}
                            >
                              {t('friends.accept')}
                            </button>
                            <button
                              type="button"
                              className="btn-details-secondary"
                              onClick={() => handleRespondClubInvitation(invitation, false)}
                              disabled={busyKey === `invite-${invitation.id}`}
                            >
                              {t('friends.reject')}
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <h4><Users size={16} /> {t('friends.myClubs', { count: myClubs.length })}</h4>
                {myClubs.length === 0 ? (
                  <p className="anime-details-empty">{t('friends.noClubsMember')}</p>
                ) : (
                  <ul className="social-list wa-clubs-list">
                    {myClubs.map(renderClubItem)}
                  </ul>
                )}

                <h4><Users size={16} /> {t('friends.publicClubs', { count: publicClubs.length })}</h4>
                {publicClubs.length === 0 ? (
                  <p className="anime-details-empty">{t('friends.noPublicClubs')}</p>
                ) : (
                  <ul className="social-list wa-clubs-list">
                    {publicClubs.map(renderClubItem)}
                  </ul>
                )}

                {clubsHasMore && !clubsLoadingMore && (
                  <button
                    type="button"
                    className="btn-details-primary"
                    onClick={() => {
                      setClubsLoadingMore(true);
                      loadClubs(true).finally(() => setClubsLoadingMore(false));
                    }}
                  >
                    {t('friends.loadMoreClubs')}
                  </button>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {clubForPosts && (
        <div className="wa-club-feed-modal" role="dialog" aria-modal="true" aria-label={t('friends.postsOf', { name: clubForPosts.name })}>
          <div className="wa-club-feed-header">
            <button type="button" className="wa-action-btn" aria-label={t('common.close')} onClick={() => setClubForPosts(null)}>
              <X size={18} />
            </button>
            <button
              type="button"
              className="wa-club-feed-title wa-club-group-title"
              title={t('friends.viewClubProfile')}
              onClick={() => openClubDetail(clubForPosts)}
            >
              <ClubAvatar name={clubForPosts.name} url={clubForPosts.avatar_url} size={32} />
              <span className="wa-club-feed-name">{clubForPosts.name}</span>
            </button>
          </div>
          <div className="wa-club-feed-body">
            {clubPostsLoading ? (
              <div className="anime-details-loading"><Loader2 size={20} className="spin" /> {t('common.loading')}</div>
            ) : clubPosts.length === 0 ? (
              <p className="anime-details-empty">{t('friends.noPosts')}</p>
            ) : (
              <ul className="wa-club-feed-list">
                {clubPosts.map((post) => (
                  <ClubPostCard
                    key={post.id}
                    post={post}
                    timeLabel={formatClubTime(post.created_at)}
                    reacting={Boolean(pendingReactionIds[post.id])}
                    onReact={(reaction) => reactToPost(post, reaction)}
                    onOpenImage={setImagePostId}
                  />
                ))}
              </ul>
            )}
          </div>
          <form className="wa-club-post-form" onSubmit={submitClubPost}>
            {postImage && (
              <div className="wa-club-post-preview">
                <img src={postImage} alt={t('friends.attachmentAlt')} />
                <button
                  type="button"
                  className="wa-club-post-remove"
                  aria-label={t('friends.removeImage')}
                  onClick={() => setPostImage('')}
                >
                  <X size={14} />
                </button>
              </div>
            )}
            <div className="wa-club-post-row">
              <label className="wa-club-post-attach" title={t('friends.attachPhoto')} aria-label={t('friends.attachPhoto')}>
                <Plus size={18} />
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={(event) => { handlePostImage(event.target.files?.[0]); event.target.value = ''; }}
                />
              </label>
              <input
                type="text"
                value={postContent}
                onChange={(event) => setPostContent(event.target.value)}
                placeholder={t('friends.postPlaceholder')}
                className="wa-club-post-input"
                aria-label={t('friends.postAria')}
                maxLength={1000}
              />
              <button
                type="submit"
                className="wa-club-post-send"
                disabled={posting || (!postContent.trim() && !postImage)}
              >
                {posting ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
                {t('friends.send')}
              </button>
            </div>
          </form>
        </div>
      )}

      {imagePost && (
        <ImageViewer
          post={imagePost}
          onClose={() => setImagePostId(null)}
          reacting={Boolean(pendingReactionIds[imagePost.id])}
          onReact={(reaction) => reactToPost(imagePost, reaction)}
        />
      )}

      {clubForChat && (
        <div className="wa-club-chat-modal" role="dialog" aria-modal="true" aria-label={t('friends.chatOf', { name: clubForChat.name })}>
          <div className="wa-club-chat-header">
            <button type="button" className="wa-action-btn" aria-label={t('common.close')} onClick={() => setClubForChat(null)}>
              <X size={18} />
            </button>
            <button
              type="button"
              className="wa-club-chat-title wa-club-group-title"
              title={t('friends.viewClubProfile')}
              onClick={() => openClubDetail(clubForChat)}
            >
              <ClubAvatar name={clubForChat.name} url={clubForChat.avatar_url} size={32} />
              <span className="wa-club-chat-name">{clubForChat.name}</span>
              <span className="wa-club-chat-subtitle">{t('friends.groupChat')}</span>
            </button>
          </div>
          <div className="wa-club-chat-body">
            {clubChatLoading ? (
              <div className="anime-details-loading"><Loader2 size={20} className="spin" /> {t('common.loading')}</div>
            ) : clubChatMessages.length === 0 ? (
              <p className="anime-details-empty">{t('friends.noMessages')}</p>
            ) : (
              <ul className="wa-club-chat-list">
                {clubChatMessages.map((msg) => (
                  <li key={msg.id} className={`wa-club-chat-item ${msg.user_id === user.id ? 'wa-club-chat-mine' : ''}`}>
                    <div className="wa-club-chat-bubble">{msg.content}</div>
                    <div className="wa-club-chat-time">{formatClubTime(msg.created_at)}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <form onSubmit={sendClubMessage} className="wa-club-chat-input-form">
            <input
              ref={clubChatInputRef}
              type="text"
              value={clubChatContent}
              onChange={(event) => setClubChatContent(event.target.value)}
              placeholder={t('friends.chatPlaceholder')}
              className="wa-club-chat-input"
              disabled={clubChatLoading}
            />
            <button type="submit" className="wa-club-chat-send" aria-label={t('chat.sendLabel')} disabled={clubChatLoading || !clubChatContent.trim()}>
              <Send size={18} />
            </button>
          </form>
        </div>
      )}

      {clubDetail && (
        <ClubDetailModal
          club={clubDetail}
          user={user}
          busyKey={busyKey}
          onClose={() => setClubDetail(null)}
          onOpenPosts={() => { openClubPosts(clubDetail); setClubDetail(null); }}
          onOpenChat={() => { openClubChat(clubDetail); setClubDetail(null); }}
          onEdit={() => setEditingClub(clubDetail)}
          onInvite={() => setInvitingClub(clubDetail)}
          onLeave={() => handleLeaveFromDetail(clubDetail)}
          onJoin={() => handleJoinFromDetail(clubDetail)}
        />
      )}

      {editingClub && (
        <ClubEditModal
          club={editingClub}
          onClose={() => setEditingClub(null)}
          onSaved={handleEditSaved}
        />
      )}

      {invitingClub && (
        <ClubInviteModal
          club={invitingClub}
          onClose={() => setInvitingClub(null)}
        />
      )}

      {profileUsername && (
        <PublicProfileModal
          username={profileUsername}
          onClose={() => setProfileUsername('')}
        />
      )}
      {chatFriend && (
        <DirectChatModal
          friend={chatFriend}
          onClose={() => { setChatFriend(null); refreshThreads(); }}
          onOpenProfile={(username) => {
            setChatFriend(null);
            refreshThreads();
            setProfileUsername(username);
          }}
        />
      )}
      {(inviteFriend || openPartyId) && (
        <WatchPartyModal
          friend={inviteFriend || undefined}
          partyId={openPartyId || undefined}
          onClose={() => {
            setInviteFriend(null);
            setOpenPartyId(null);
            refreshFriends();
            socialAPI.getWatchParties().then((data) => setParties(data.parties || [])).catch(() => {});
            socialAPI.getDirectThreads().then((data) => setThreads(data.threads || [])).catch(() => {});
          }}
        />
      )}
    </div>
  );
};

export default FriendsPage;
