// Let authors keep an ordinary fenced block in MDX. Pass its source to
// AnnotatedCode before Shiki turns it into HTML, so it only gets highlighted
// once. Self-closing listings read their source from props as usual.
export function remarkAnnotatedCode() {
  return (tree, file) => {
    function visit(node) {
      if (node.type !== 'mdxJsxFlowElement' || node.name !== 'AnnotatedCode') {
        node.children?.forEach(visit);
        return;
      }
      if (!node.children.length) return;
      const [fence] = node.children;
      if (node.children.length !== 1 || fence.type !== 'code' || !fence.lang || fence.meta) {
        file.fail('Inside AnnotatedCode, use one code fence with a language and no extra metadata.', node);
      }
      if (node.attributes.some(attr => ['code', 'source', 'lang', 'tabs'].includes(attr.name))) {
        file.fail('The fence supplies the code and language. Omit code, source, lang and tabs.', node);
      }
      node.attributes.push(
        { type: 'mdxJsxAttribute', name: 'code', value: fence.value },
        { type: 'mdxJsxAttribute', name: 'lang', value: fence.lang },
      );
      node.children = [];
    }
    visit(tree);
  };
}
