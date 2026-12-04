import FriendshipActions from "../components/friends/FriendshipActions.jsx";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import Avatar from "../components/ui/Avatar.jsx";
import PostCard from "../components/posts/PostCard.jsx";
import ContentState from "../components/ui/ContentState.jsx";

import { getUserProfile } from "../api/users.js";
import { getUserPosts } from "../api/posts.js";
import { useAuth } from "../hooks/useAuth.js";
import { formatPostDate } from "../utils/postUtils.js";

import "../styles/social.css";

export default function UserProfilePage() {
  const { userId } = useParams();
  const { user, logout } = useAuth();

  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadProfile() {
      setLoading(true);
      setError(null);
      setProfile(null);
      setPosts([]);

      try {
        if (!/^[1-9]\d*$/.test(userId) ||
            Number(userId) > 2147483647) {
          throw new Error("Invalid user ID.");
        }

        const [profileData, postsData] = await Promise.all([
          getUserProfile(userId, {
            signal: controller.signal,
          }),
          getUserPosts(userId, {
            signal: controller.signal,
          }),
        ]);

        if (!active) return;

        setProfile(profileData.user);
        setPosts(postsData.posts);
      } catch (err) {
        if (!active || controller.signal.aborted) return;

        if (err.status === 401) {
          logout();
          return;
        }

        setError(err.message || "Unable to load profile.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();

    return () => {
      active = false;
      controller.abort();
    };
  }, [userId, retry, logout]);

  if (loading) {
    return <ContentState type="loading" title="Loading profile..." />;
  }

  if (error) {
    return (
      <ContentState
        type="error"
        title="Unable to load profile"
        description={error}
        onRetry={() => setRetry(n => n + 1)}
      />
    );
  }

  if (!profile) return null;

  return (
    <section className="feed-page">
      <header className="feed-page-header">
        <h1>User Profile</h1>
      </header>

      <section className="post-card social-profile">
        <div className="social-profile-header">
          <Avatar username={profile.username} size={80} />

          <div>
            <h2>{profile.username}</h2>
            <p>
              {profile.user_id === user?.user_id
                ? "Your profile"
                : "Community member"}
            </p>
            <p>Joined {formatPostDate(profile.created_at)}</p>
          </div>
        </div>

        <p className="social-bio">
          {profile.bio || "No bio provided."}
        </p>

        <FriendshipActions
          key={profile.user_id}
          userId={profile.user_id}
          onChanged={() => setRetry(value => value + 1)}
        />

        <div className="social-stats">
          <div>
            <strong>{profile.post_count ?? 0}</strong>
            <span>Posts</span>
          </div>

          <div>
            <strong>{profile.friend_count ?? 0}</strong>
            <span>Friends</span>
          </div>

          <div>
            <strong>{profile.likes_received ?? 0}</strong>
            <span>Likes received</span>
          </div>
        </div>
      </section>

      <section className="feed-section">
        <h2>Posts by {profile.username}</h2>

        {posts.length === 0 ? (
          <ContentState
            type="empty"
            title="No posts yet"
          />
        ) : (
          <div className="feed-post-list">
            {posts.map(post => (
              <PostCard
                key={post.post_id}
                post={{
                  ...post,
                  user_id: profile.user_id,
                  username: profile.username,
                }}
                currentUser={user}
              />
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
