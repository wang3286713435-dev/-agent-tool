import test from "node:test";
import assert from "node:assert/strict";
import { parseWechatPublishHistoryHtml } from "../src/wechat-history.js";

test("parseWechatPublishHistoryHtml extracts service account article metadata", () => {
  const html = `
<!doctype html>
<html>
<body>
<script>
  window.wx = {};
  window.wx.commonData = {
    data: {
      user_name: "gh_test",
      nick_name: "卓羽智能"
    }
  };
  let publish_page;
  publish_page = {"total_count":1,"publish_count":0,"masssend_count":1,"publish_list":[{"publish_type":101,"publish_info":"{&quot;type&quot;:9,&quot;msgid&quot;:1000000001,&quot;sent_info&quot;:{&quot;time&quot;:1777618039},&quot;appmsg_info&quot;:[{&quot;appmsgid&quot;:2247485038,&quot;content_url&quot;:&quot;https:\\/\\/mp.weixin.qq.com\\/s\\/abc123&quot;,&quot;title&quot;:&quot;从顶层设计到项目实践&quot;,&quot;digest&quot;:&quot;测试摘要&quot;,&quot;cover&quot;:&quot;https:\\/\\/example.com\\/cover.jpg&quot;,&quot;read_num&quot;:10,&quot;like_num&quot;:2,&quot;share_num&quot;:3,&quot;comment_num&quot;:1,&quot;itemidx&quot;:1,&quot;can_modify&quot;:1,&quot;is_deleted&quot;:false}]}"}],"featured_count":0};
  if (!window.wx.cgiData) {
    window.wx.cgiData = {};
  }
</script>
</body>
</html>`;

  const parsed = parseWechatPublishHistoryHtml(html);
  assert.equal(parsed.account.nickname, "卓羽智能");
  assert.equal(parsed.account.username, "gh_test");
  assert.equal(parsed.meta.total_count, 1);
  assert.equal(parsed.articles.length, 1);
  assert.equal(parsed.articles[0].title, "从顶层设计到项目实践");
  assert.equal(parsed.articles[0].url, "https://mp.weixin.qq.com/s/abc123");
  assert.equal(parsed.articles[0].read_num, 10);
  assert.equal(parsed.articles[0].share_num, 3);
});
