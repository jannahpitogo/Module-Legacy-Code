import { apiService } from "../lib/api.mjs";
import { state, hasCurrentUserRebloomed } from "../lib/state.mjs";

/**
 * Create a bloom component
 * @param {string} template - The ID of the template to clone
 * @param {Object} bloom - The bloom data
 * @returns {DocumentFragment} - The bloom fragment of UI, for items in the Timeline
 * btw a bloom object is composed thus
 * {"id": Number,
 * "sender": username,
 * "content": "string from textarea",
 * "sent_timestamp": "datetime as ISO 8601 formatted string"}

 */
const createBloom = (template, bloom, options = {}) => {
  if (!bloom) return;
  const bloomFrag = document.getElementById(template).content.cloneNode(true);
  const bloomParser = new DOMParser();
  const isRebloom = Boolean(bloom.rebloom_of);
  const isNestedOriginal = options.isNestedOriginal === true;

  const bloomArticle = bloomFrag.querySelector("[data-bloom]");
  const bloomUsername = bloomFrag.querySelector("[data-username]");
  const bloomTime = bloomFrag.querySelector("[data-time]");
  const bloomTimeLink = bloomFrag.querySelector("a:has(> [data-time])");
  const bloomContent = bloomFrag.querySelector("[data-content]");

  bloomArticle.setAttribute("data-bloom-id", bloom.id);
  bloomUsername.setAttribute("href", `/profile/${bloom.sender}`);
  bloomUsername.textContent = bloom.sender;
  bloomTime.textContent = _formatTimestamp(bloom.sent_timestamp);
  bloomTimeLink.setAttribute("href", `/bloom/${bloom.id}`);

  if (isRebloom && !isNestedOriginal) {
    const rebloomMeta = document.createElement("div");
    rebloomMeta.className = "bloom__rebloom-meta";
    rebloomMeta.textContent = `Rebloomed from ${bloom.original_sender}`;
    bloomArticle.append(rebloomMeta);

    const originalBloom = {
      id: bloom.rebloom_of,
      sender: bloom.original_sender,
      content: bloom.content,
      sent_timestamp: bloom.original_sent_timestamp,
      rebloom_count: 0,
    };

    const originalBloomFrag = createBloom(template, originalBloom, {
      isNestedOriginal: true,
    });
    const originalBloomArticle =
      originalBloomFrag.querySelector("[data-bloom]");
    originalBloomArticle.classList.add("bloom__rebloom-original");
    bloomContent.append(originalBloomFrag);
  } else {
    bloomContent.replaceChildren(
      ...bloomParser.parseFromString(
        _formatHashtags(bloom.content),
        "text/html",
      ).body.childNodes,
    );
  }

  if (bloom.rebloom_count > 0) {
    const rebloomCount = document.createElement("div");
    rebloomCount.className = "bloom__rebloom-count";
    rebloomCount.textContent = `${bloom.rebloom_count} rebloom${bloom.rebloom_count === 1 ? "" : "s"}`;
    bloomArticle.append(rebloomCount);
  }

  if (
    state.isLoggedIn &&
    !isNestedOriginal &&
    !(options.isProfileView && (isRebloom || hasCurrentUserRebloomed(bloom.id)))
  ) {
    const rebloomButton = document.createElement("button");
    rebloomButton.type = "button";
    rebloomButton.className = "bloom__rebloom-button";
    rebloomButton.textContent = "Rebloom";
    rebloomButton.addEventListener("click", () => {
      apiService.rebloom(bloom.id);
    });
    bloomArticle.append(rebloomButton);
  }

  return bloomFrag;
};

function _formatHashtags(text) {
  if (!text) return text;
  return text.replace(
    /\B#[^#]+/g,
    (match) => `<a href="/hashtag/${match.slice(1)}">${match}</a>`,
  );
}

function _formatTimestamp(timestamp) {
  if (!timestamp) return "";

  try {
    const date = new Date(timestamp);
    const now = new Date();
    const diffSeconds = Math.floor((now - date) / 1000);

    // Less than a minute
    if (diffSeconds < 60) {
      return `${diffSeconds}s`;
    }

    // Less than an hour
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) {
      return `${diffMinutes}m`;
    }

    // Less than a day
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) {
      return `${diffHours}h`;
    }

    // Less than a week
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) {
      return `${diffDays}d`;
    }

    // Format as month and day for older dates
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
    }).format(date);
  } catch (error) {
    console.error("Failed to format timestamp:", error);
    return "";
  }
}

export { createBloom };
