import { apiService, state } from "../index.mjs";

/**
 * Create a profile component
 * @param {string} template - The ID of the template to clone
 * @param {Object} profileData - The profile data to display
 * @returns {DocumentFragment} - The profile UI
 */
function createProfile(template, { profileData, whoToFollow, isLoggedIn }) {
  if (!template || !profileData) return;
  const profileElement = document
    .getElementById(template)
    .content.cloneNode(true);

  const usernameEl = profileElement.querySelector("[data-username]");
  const bloomCountEl = profileElement.querySelector("[data-bloom-count]");
  const followingCountEl = profileElement.querySelector(
    "[data-following-count]",
  );
  const followerCountEl = profileElement.querySelector("[data-follower-count]");
  const profileStatLabels =
    profileElement.querySelectorAll(".profile__stat dt");
  const followButtonEl = profileElement.querySelector("[data-action='follow']");
  const whoToFollowContainer = profileElement.querySelector(
    ".profile__who-to-follow",
  );

  const followListsSection = document.createElement("section");
  followListsSection.className = "profile__follow-lists";
  followListsSection.hidden = true;
  const followListsHeading = document.createElement("h4");
  followListsHeading.className = "profile__follow-lists-title";
  const followLists = document.createElement("ul");
  followLists.className = "profile__follow-lists-content";
  followListsSection.append(followListsHeading, followLists);

  const currentUserProfile = state.profiles.find(
    (profile) => profile.username === state.currentUser,
  );
  const currentUserFollows = new Set(currentUserProfile?.follows || []);

  function createStatToggle(label, users) {
    const usersList = users || [];
    const statButton = document.createElement("button");
    statButton.type = "button";
    statButton.className = "profile__stat-button";
    statButton.textContent = label;
    statButton.addEventListener("click", () => {
      const isOpen = followListsSection.hidden === false;
      const sameList = followListsHeading.textContent === label;

      if (isOpen && sameList) {
        followListsSection.hidden = true;
        followLists.replaceChildren();
        return;
      }

      followListsHeading.textContent = label;
      followListsSection.hidden = false;
      followLists.replaceChildren();

      if (usersList.length === 0) {
        const empty = document.createElement("li");
        empty.className = "profile__follow-list-item";
        empty.textContent = "No users";
        followLists.append(empty);
        return;
      }

      for (const username of usersList) {
        const item = document.createElement("li");
        item.className = "profile__follow-list-item";

        const link = document.createElement("a");
        link.textContent = username;
        link.setAttribute("href", `/profile/${username}`);
        item.append(link);

        if (isLoggedIn && currentUserFollows.has(username)) {
          const unfollowButton = document.createElement("button");
          unfollowButton.type = "button";
          unfollowButton.className = "profile__follow-list-unfollow";
          unfollowButton.textContent = "Unfollow";
          unfollowButton.setAttribute("data-action", "unfollow");
          unfollowButton.setAttribute("data-username", username);
          unfollowButton.addEventListener("click", handleFollow);
          item.append(unfollowButton);
        }

        followLists.append(item);
      }
    });

    return statButton;
  }

  // Populate with data
  usernameEl.querySelector("h2").textContent = profileData.username || "";
  usernameEl.setAttribute("href", `/profile/${profileData.username}`);
  bloomCountEl.textContent = profileData.total_blooms || 0;
  followerCountEl.textContent = profileData.followers?.length || 0;
  followingCountEl.textContent = profileData.follows?.length || 0;
  const followingLabel = profileStatLabels[0];
  const followersLabel = profileStatLabels[1];
  followingLabel?.replaceChildren(
    createStatToggle("Following", profileData.follows),
  );
  followersLabel?.replaceChildren(
    createStatToggle("Followers", profileData.followers),
  );
  followButtonEl.setAttribute("data-username", profileData.username || "");
  followButtonEl.hidden = profileData.is_self || !isLoggedIn;
  followButtonEl.textContent = profileData.is_following ? "Unfollow" : "Follow";
  followButtonEl.setAttribute(
    "data-action",
    profileData.is_following ? "unfollow" : "follow",
  );
  followButtonEl.addEventListener("click", handleFollow);

  if (whoToFollow.length > 0) {
    const whoToFollowList = whoToFollowContainer.querySelector(
      "[data-who-to-follow]",
    );
    const whoToFollowTemplate = document.querySelector("#who-to-follow-chip");
    for (const userToFollow of whoToFollow) {
      const wtfElement = whoToFollowTemplate.content.cloneNode(true);
      const usernameLink = wtfElement.querySelector("a[data-username]");
      usernameLink.innerText = userToFollow.username;
      usernameLink.setAttribute("href", `/profile/${userToFollow.username}`);
      const followButton = wtfElement.querySelector("button");
      followButton.setAttribute("data-username", userToFollow.username);
      followButton.addEventListener("click", handleFollow);
      followButton.hidden = !isLoggedIn;

      whoToFollowList.appendChild(wtfElement);
    }
  } else {
    whoToFollowContainer.innerText = "";
  }

  const profileStats = profileElement.querySelector(".profile__stats");
  profileStats?.after(followListsSection);

  return profileElement;
}

async function handleFollow(event) {
  const button = event.target;
  const username = button.getAttribute("data-username");
  if (!username) return;

  if (button.getAttribute("data-action") === "unfollow") {
    await apiService.unfollowUser(username);
  } else {
    await apiService.followUser(username);
  }
  await apiService.getWhoToFollow();
}

export { createProfile, handleFollow };
