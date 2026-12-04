from base64 import b64encode
from html import escape
from urllib.parse import urlsplit

from markdown_it import MarkdownIt
from mdit_py_plugins.front_matter import front_matter_plugin
from mdit_py_plugins.tasklists import tasklists_plugin

from .notes import MAX_NOTE_BYTES
from .storage import PlanError


MAX_IMAGE_BYTES = 1024 * 1024
MAX_PREVIEW_IMAGE_BYTES = 3 * MAX_IMAGE_BYTES


def render_link(renderer, tokens, index, options, env):
    token = tokens[index]
    href = token.attrGet("href") or ""
    try:
        target = urlsplit(href)
        external = (target.scheme in {"https", "http"} and target.hostname) or target.scheme == "mailto"
    except ValueError:
        external = False
    if external:
        token.attrSet("target", "_blank")
        token.attrSet("rel", "noopener noreferrer")
    else:
        token.attrs.pop("href", None)
    return renderer.renderToken(tokens, index, options, env)


def render_image(renderer, tokens, index, options, env):
    token = tokens[index]
    limit = min(env["image_budget"], MAX_IMAGE_BYTES)
    image = env["read_image"](token.attrGet("src") or "", limit) if limit else None
    if image is None:
        label = renderer.renderInlineAsText(token.children or [], options, env) or "Untitled image"
        return f'<span class="markdown-attachment">Image: {escape(label)}</span>'
    mime_type, data = image
    env["image_budget"] -= len(data)
    token.attrSet("src", f"data:{mime_type};base64,{b64encode(data).decode('ascii')}")
    return renderer.image(tokens, index, options, env)


MARKDOWN = MarkdownIt("js-default", {"html": False})
MARKDOWN.use(front_matter_plugin).use(tasklists_plugin, label=True)
MARKDOWN.add_render_rule("link_open", render_link)
MARKDOWN.add_render_rule("image", render_image)


def render_markdown(content, read_image):
    if not isinstance(content, str):
        raise ValueError("Markdown content must be text.")
    if len(content.encode("utf-8")) > MAX_NOTE_BYTES:
        raise PlanError(413, "The Markdown preview supports notes up to 1 MB.")
    return MARKDOWN.render(content, {"read_image": read_image, "image_budget": MAX_PREVIEW_IMAGE_BYTES})
