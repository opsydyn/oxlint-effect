import { defineRule, type ESTree } from "@oxlint/plugins";

// These rules also cover pure TypeScript modules with no Effect import.
const control = defineRule({
  create(context) {
    const branch = (node: ESTree.Node) =>
      context.report({
        node,
        message: "Use a matcher, a typed error channel or a collection fold.",
      });
    return {
      IfStatement: branch,
      SwitchStatement: branch,
      ConditionalExpression: branch,
      TryStatement: branch,
      ForStatement: branch,
      ForOfStatement: branch,
      ForInStatement: branch,
      DoWhileStatement: branch,
      WhileStatement: branch,
    };
  },
});

const writes = defineRule({
  create(context) {
    const write = (node: ESTree.Node) =>
      context.report({
        node,
        message: "Use const bindings and return new values instead of changing existing state.",
      });
    return {
      VariableDeclaration(node) {
        if (node.kind === "let" || node.kind === "var") write(node);
      },
      AssignmentExpression: write,
      UpdateExpression: write,
      UnaryExpression(node) {
        if (node.operator === "delete") write(node);
      },
    };
  },
});

const collections = /^(?:Map|Set|WeakMap|WeakSet|Array)$/;
const arrayWrites = /^(?:push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin)$/;

// Resolve ambiguous set/add/delete calls only on visibly native collections.
// A database client or persistent builder can have the same method names.
function nativeCollection(
  node: ESTree.Node & { name: string },
  context: import("@oxlint/plugins").Context,
) {
  for (
    let scope: import("@oxlint/plugins").Scope | null = context.sourceCode.getScope(node);
    scope;
    scope = scope.upper
  ) {
    const binding = scope.set.get(node.name);
    if (!binding) continue;
    return binding.defs.some(({ name, node: declaration }) => {
      const init = declaration.type === "VariableDeclarator" && declaration.init;
      const type = name.type === "Identifier" && name.typeAnnotation?.typeAnnotation;
      const target =
        init && init.type === "NewExpression"
          ? init.callee
          : type && type.type === "TSTypeReference" && type.typeName;
      return target && target.type === "Identifier" && collections.test(target.name);
    });
  }
  return false;
}

const mutation = defineRule({
  create(context) {
    const reject = (node: ESTree.Node) =>
      context.report({
        node,
        message: "Use persistent collections or a non-mutating transformation.",
      });
    return {
      NewExpression(node) {
        if (node.callee.type === "Identifier" && collections.test(node.callee.name)) reject(node);
      },
      CallExpression(node) {
        const member = node.callee;
        if (member.type !== "MemberExpression") return;
        const { object, property, computed } = member;
        const key =
          !computed && property.type === "Identifier"
            ? property.name
            : property.type === "Literal" && typeof property.value === "string"
              ? property.value
              : "";
        // Do not conflate Effect's Array.sort / HashMap.set with instance writes.
        if (
          object.type === "Identifier" &&
          /^(add|delete|clear|set)$/.test(key) &&
          nativeCollection(object, context)
        )
          reject(node);
        if (object.type === "Identifier" && /^[A-Z]/.test(object.name)) {
          if (
            object.name === "Object" &&
            /^(assign|defineProperty|defineProperties|setPrototypeOf)$/.test(key)
          )
            reject(node);
          return;
        }
        if (arrayWrites.test(key)) reject(node);
      },
    };
  },
});

// Readonly<T> protects exactly one level. Every nested type is visited again.
function wrapped(node: ESTree.Node) {
  const params = node.parent;
  return (
    params?.type === "TSTypeParameterInstantiation" &&
    params.parent.type === "TSTypeReference" &&
    params.parent.typeName.type === "Identifier" &&
    params.parent.typeName.name === "Readonly"
  );
}

const readonlyData = defineRule({
  create(context) {
    const reject = (node: ESTree.Node) =>
      context.report({
        node,
        message: "Require readonly data at each level, including nested objects and collections.",
      });
    const sequence = (node: ESTree.TSArrayType | ESTree.TSTupleType) => {
      if (
        !(node.parent.type === "TSTypeOperator" && node.parent.operator === "readonly") &&
        !wrapped(node)
      )
        reject(node);
    };
    const field = (node: ESTree.TSPropertySignature | ESTree.TSIndexSignature) => {
      if (!node.readonly && !wrapped(node.parent)) reject(node);
    };
    return {
      TSPropertySignature: field,
      TSIndexSignature: field,
      TSArrayType: sequence,
      TSTupleType: sequence,
      TSTypeReference(node) {
        const name = node.typeName;
        if (name.type !== "Identifier") return;
        if (collections.test(name.name) || (name.name === "Record" && !wrapped(node))) reject(node);
      },
      PropertyDefinition(node) {
        if (!node.readonly) reject(node);
      },
      TSParameterProperty(node) {
        if (!node.readonly) reject(node);
      },
      TSMappedType(node) {
        if ((!node.readonly || node.readonly === "-") && !wrapped(node)) reject(node);
      },
    };
  },
});

export const functionalRules = {
  "no-imperative-control-flow": control,
  "no-reassignment": writes,
  "no-mutable-collections": mutation,
  "require-deep-readonly": readonlyData,
};
