import { Extension } from '@tiptap/core';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    indent: {
      indent: () => ReturnType;
      outdent: () => ReturnType;
    };
  }
}

export const Indent = Extension.create({
  name: 'indent',

  addOptions() {
    return {
      types: ['paragraph', 'heading', 'blockquote'],
      minLevel: 0,
      maxLevel: 8,
    };
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => {
              const indentAttr = element.getAttribute('data-indent');
              return indentAttr ? parseInt(indentAttr, 10) : 0;
            },
            renderHTML: (attributes) => {
              if (!attributes.indent) {
                return {};
              }
              return {
                'data-indent': attributes.indent,
                style: `margin-left: ${attributes.indent * 1.5}rem`,
              };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      indent:
        () =>
        ({ tr, state, dispatch }) => {
          const { selection } = state;
          let applied = false;
          tr.doc.nodesBetween(selection.from, selection.to, (node, pos) => {
            if (this.options.types.includes(node.type.name)) {
              const indent = (node.attrs.indent || 0) + 1;
              if (indent <= this.options.maxLevel) {
                if (dispatch) {
                  tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent });
                }
                applied = true;
              }
            }
          });
          if (dispatch && applied) {
            dispatch(tr);
          }
          return applied;
        },
      outdent:
        () =>
        ({ tr, state, dispatch }) => {
          const { selection } = state;
          let applied = false;
          tr.doc.nodesBetween(selection.from, selection.to, (node, pos) => {
            if (this.options.types.includes(node.type.name)) {
              const indent = (node.attrs.indent || 0) - 1;
              if (indent >= this.options.minLevel) {
                if (dispatch) {
                  tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent });
                }
                applied = true;
              }
            }
          });
          if (dispatch && applied) {
            dispatch(tr);
          }
          return applied;
        },
    };
  },
});
